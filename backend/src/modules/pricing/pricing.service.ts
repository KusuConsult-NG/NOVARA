import { v4 as uuid } from 'uuid';
import { getDb } from '../../db/database.js';
import { estimateDurationMinutes, estimateRoadDistanceKm, isPointInPolygon, LatLng } from '../../lib/geo.js';

export interface StopInput {
  address: string;
  lat: number;
  lng: number;
  stopType?: 'pickup' | 'intermediate' | 'destination';
}

export interface FareEstimateResult {
  estimateId: string;
  city: string;
  categoryCode: string;
  categoryName: string;
  distanceKm: number;
  durationMins: number;
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  bookingFee: number;
  additionalStopCharge: number;
  airportSurcharge: number;
  tollCharge: number;
  dynamicMultiplier: number;
  dynamicSurcharge: number;
  discount: number;
  totalEstimated: number;
  minimumFareApplied: boolean;
  cancellationFee: number;
  freeCancelSecs: number;
  dynamicPricingActive: boolean;
}

export function validateServiceArea(city: string, pickup: LatLng, destination: LatLng): {
  supported: boolean;
  reason?: string;
  isAirportTrip: boolean;
  airportSurcharge: number;
  maxSearchRadiusKm: number;
} {
  const db = getDb();
  const zones = db
    .prepare('SELECT * FROM geofences WHERE city = ? AND active = 1')
    .all(city) as Array<{
      id: string;
      name: string;
      zone_type: string;
      polygon_json: string;
      pickup_allowed: number;
      destination_allowed: number;
      airport_surcharge_ngn: number;
      max_search_radius_km: number;
    }>;

  if (zones.length === 0) {
    return {
      supported: false,
      reason: `Novara Ride is not currently active in ${city}`,
      isAirportTrip: false,
      airportSurcharge: 0,
      maxSearchRadiusKm: 10
    };
  }

  // Check restricted areas first
  for (const z of zones.filter((z) => z.zone_type === 'restricted_area')) {
    const poly = JSON.parse(z.polygon_json) as Array<[number, number]>;
    if ((!z.pickup_allowed && isPointInPolygon(pickup, poly)) || (!z.destination_allowed && isPointInPolygon(destination, poly))) {
      return {
        supported: false,
        reason: `Location falls within restricted zone: ${z.name}`,
        isAirportTrip: false,
        airportSurcharge: 0,
        maxSearchRadiusKm: z.max_search_radius_km
      };
    }
  }

  // Check city boundary or service zone coverage
  const coverageZones = zones.filter((z) => z.zone_type === 'city_boundary' || z.zone_type === 'service_zone');
  const pickupCovered = coverageZones.some((z) => isPointInPolygon(pickup, JSON.parse(z.polygon_json)));
  const destCovered = coverageZones.some((z) => isPointInPolygon(destination, JSON.parse(z.polygon_json)));

  if (!pickupCovered || !destCovered) {
    return {
      supported: false,
      reason: `Pickup or destination is outside the configured ${city} service area`,
      isAirportTrip: false,
      airportSurcharge: 0,
      maxSearchRadiusKm: 12
    };
  }

  // Check airport zones
  let isAirportTrip = false;
  let airportSurcharge = 0;
  for (const z of zones.filter((z) => z.zone_type === 'airport_zone')) {
    const poly = JSON.parse(z.polygon_json) as Array<[number, number]>;
    if (isPointInPolygon(pickup, poly) || isPointInPolygon(destination, poly)) {
      isAirportTrip = true;
      airportSurcharge = Math.max(airportSurcharge, z.airport_surcharge_ngn || 0);
    }
  }

  const maxSearchRadiusKm = Math.max(...coverageZones.map((z) => z.max_search_radius_km || 12));
  return { supported: true, isAirportTrip, airportSurcharge, maxSearchRadiusKm };
}

export function calculateFareEstimate(params: {
  customerUserId?: string;
  city: string;
  categoryCode: string;
  stops: StopInput[];
  promoCode?: string;
  tollCharge?: number;
  isAirportOverride?: boolean;
}): FareEstimateResult {
  const db = getDb();
  if (params.stops.length < 2) {
    throw new Error('At least pickup and destination stops are required');
  }

  const pickup = params.stops[0];
  const destination = params.stops[params.stops.length - 1];
  const geoCheck = validateServiceArea(params.city, pickup, destination);
  if (!geoCheck.supported) {
    throw new Error(geoCheck.reason || 'Location outside service area');
  }

  const category = db
    .prepare('SELECT * FROM ride_categories WHERE code = ? AND active = 1')
    .get(params.categoryCode) as { code: string; name: string } | undefined;
  if (!category) {
    throw new Error(`Ride category "${params.categoryCode}" is unavailable`);
  }

  const rule = db
    .prepare('SELECT * FROM ride_pricing_rules WHERE city = ? AND category_code = ? AND active = 1 ORDER BY updated_at DESC LIMIT 1')
    .get(params.city, params.categoryCode) as
    | {
        base_fare_ngn: number;
        per_km_ngn: number;
        per_min_ngn: number;
        minimum_fare_ngn: number;
        booking_fee_ngn: number;
        additional_stop_ngn: number;
        airport_surcharge_ngn: number;
        toll_charge_ngn: number;
        free_cancel_secs: number;
        cancellation_fee_ngn: number;
        dynamic_pricing_enabled: number;
        dynamic_min_multiplier: number;
        dynamic_max_multiplier: number;
        weekend_multiplier: number;
      }
    | undefined;

  if (!rule) {
    throw new Error(`No active pricing rule configured for ${params.city} / ${params.categoryCode}`);
  }

  const distanceKm = estimateRoadDistanceKm(params.stops);
  const durationMins = estimateDurationMinutes(distanceKm);
  const intermediateStops = Math.max(0, params.stops.length - 2);

  const baseFare = rule.base_fare_ngn;
  const distanceCharge = Math.round(distanceKm * rule.per_km_ngn);
  const timeCharge = Math.round(durationMins * rule.per_min_ngn);
  const bookingFee = rule.booking_fee_ngn;
  const additionalStopCharge = intermediateStops * rule.additional_stop_ngn;
  const isAirport = Boolean(params.isAirportOverride || geoCheck.isAirportTrip || params.categoryCode === 'airport');
  const airportSurcharge = isAirport ? Math.max(rule.airport_surcharge_ngn, geoCheck.airportSurcharge) : 0;
  const tollCharge = params.tollCharge ?? rule.toll_charge_ngn ?? 0;

  // Dynamic pricing (Section 42 — disabled until management approves/enables)
  let dynamicMultiplier = 1.0;
  let dynamicPricingActive = false;
  if (rule.dynamic_pricing_enabled === 1) {
    const activeRequests = (
      db
        .prepare(`SELECT COUNT(*) as c FROM rides WHERE city = ? AND status IN ('requested', 'searching_for_driver')`)
        .get(params.city) as { c: number }
    ).c;
    const availableDrivers = (
      db
        .prepare(`SELECT COUNT(*) as c FROM driver_availability WHERE city = ? AND is_online = 1 AND is_available = 1 AND location_stale = 0`)
        .get(params.city) as { c: number }
    ).c;
    const demandRatio = availableDrivers > 0 ? activeRequests / availableDrivers : activeRequests > 0 ? 2.0 : 1.0;
    const rawMultiplier = demandRatio > 1 ? 1 + (demandRatio - 1) * 0.35 : 1.0;
    dynamicMultiplier = Number(
      Math.min(rule.dynamic_max_multiplier, Math.max(rule.dynamic_min_multiplier, rawMultiplier)).toFixed(2)
    );
    dynamicPricingActive = dynamicMultiplier > 1.0;
  }

  const coreSubtotal = baseFare + distanceCharge + timeCharge;
  const dynamicSurcharge = dynamicPricingActive ? Math.round(coreSubtotal * (dynamicMultiplier - 1)) : 0;
  const surchargesTotal = bookingFee + additionalStopCharge + airportSurcharge + tollCharge + dynamicSurcharge;

  // Promo discount
  let discount = 0;
  if (params.promoCode) {
    const promo = db
      .prepare('SELECT * FROM ride_promotions WHERE UPPER(code) = UPPER(?) AND active = 1')
      .get(params.promoCode) as
      | { discount_type: string; discount_value: number; max_discount_ngn: number | null; city: string | null }
      | undefined;
    if (promo && (!promo.city || promo.city === params.city)) {
      const preDiscount = coreSubtotal + surchargesTotal;
      discount =
        promo.discount_type === 'percentage'
          ? Math.round((preDiscount * promo.discount_value) / 100)
          : Math.round(promo.discount_value);
      if (promo.max_discount_ngn && discount > promo.max_discount_ngn) {
        discount = promo.max_discount_ngn;
      }
    }
  }

  const rawTotal = Math.max(0, coreSubtotal + surchargesTotal - discount);
  const minimumFareApplied = rawTotal < rule.minimum_fare_ngn;
  const totalEstimated = Math.max(rule.minimum_fare_ngn, rawTotal);

  const estimateId = uuid();
  const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
  const breakdown = {
    baseFare,
    distanceCharge,
    timeCharge,
    bookingFee,
    additionalStopCharge,
    airportSurcharge,
    tollCharge,
    dynamicMultiplier,
    dynamicSurcharge,
    discount,
    minimumFareApplied
  };

  db.prepare(
    `INSERT INTO fare_estimates
     (id, customer_user_id, city, category_code, distance_km, duration_mins, base_fare_ngn, distance_charge_ngn, time_charge_ngn, surcharges_ngn, discount_ngn, dynamic_multiplier, total_estimated_ngn, breakdown_json, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    estimateId,
    params.customerUserId || null,
    params.city,
    params.categoryCode,
    distanceKm,
    durationMins,
    baseFare,
    distanceCharge,
    timeCharge,
    surchargesTotal,
    discount,
    dynamicMultiplier,
    totalEstimated,
    JSON.stringify(breakdown),
    expiresAt
  );

  return {
    estimateId,
    city: params.city,
    categoryCode: params.categoryCode,
    categoryName: category.name,
    distanceKm,
    durationMins,
    baseFare,
    distanceCharge,
    timeCharge,
    bookingFee,
    additionalStopCharge,
    airportSurcharge,
    tollCharge,
    dynamicMultiplier,
    dynamicSurcharge,
    discount,
    totalEstimated,
    minimumFareApplied,
    cancellationFee: rule.cancellation_fee_ngn,
    freeCancelSecs: rule.free_cancel_secs,
    dynamicPricingActive
  };
}

export function calculateFinalFare(params: {
  city: string;
  categoryCode: string;
  estimatedFare: number;
  waitingMinutes?: number;
  actualDistanceKm?: number;
  actualDurationMins?: number;
  estimatedDistanceKm?: number;
  estimatedDurationMins?: number;
}): { finalFare: number; fareDifferenceReason: string | null } {
  const db = getDb();
  const rule = db
    .prepare('SELECT * FROM ride_pricing_rules WHERE city = ? AND category_code = ? AND active = 1 LIMIT 1')
    .get(params.city, params.categoryCode) as
    | {
        per_km_ngn: number;
        per_min_ngn: number;
        minimum_fare_ngn: number;
        waiting_grace_mins: number;
        waiting_per_min_ngn: number;
      }
    | undefined;

  if (!rule) {
    return { finalFare: params.estimatedFare, fareDifferenceReason: null };
  }

  let delta = 0;
  const reasons: string[] = [];

  const waitMins = params.waitingMinutes || 0;
  if (waitMins > rule.waiting_grace_mins) {
    const billableWait = Math.ceil(waitMins - rule.waiting_grace_mins);
    const waitCharge = billableWait * rule.waiting_per_min_ngn;
    delta += waitCharge;
    reasons.push(`Waiting time (${billableWait} min beyond ${rule.waiting_grace_mins}-min grace): +₦${waitCharge}`);
  }

  if (
    params.actualDistanceKm !== undefined &&
    params.estimatedDistanceKm !== undefined &&
    Math.abs(params.actualDistanceKm - params.estimatedDistanceKm) >= 0.5
  ) {
    const distDiff = Number((params.actualDistanceKm - params.estimatedDistanceKm).toFixed(2));
    const distCharge = Math.round(distDiff * rule.per_km_ngn);
    delta += distCharge;
    reasons.push(`Route distance adjustment (${distDiff > 0 ? '+' : ''}${distDiff} km): ${distCharge >= 0 ? '+' : '-'}₦${Math.abs(distCharge)}`);
  }

  if (
    params.actualDurationMins !== undefined &&
    params.estimatedDurationMins !== undefined &&
    Math.abs(params.actualDurationMins - params.estimatedDurationMins) >= 3
  ) {
    const durDiff = Math.round(params.actualDurationMins - params.estimatedDurationMins);
    const timeCharge = Math.round(durDiff * rule.per_min_ngn);
    delta += timeCharge;
    reasons.push(`Journey duration adjustment (${durDiff > 0 ? '+' : ''}${durDiff} min): ${timeCharge >= 0 ? '+' : '-'}₦${Math.abs(timeCharge)}`);
  }

  const finalFare = Math.max(rule.minimum_fare_ngn, Math.round(params.estimatedFare + delta));
  return {
    finalFare,
    fareDifferenceReason: reasons.length > 0 ? reasons.join('; ') : null
  };
}
