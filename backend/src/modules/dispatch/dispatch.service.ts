import { v4 as uuid } from 'uuid';
import { getDb } from '../../db/database.js';
import { estimateDurationMinutes, haversineKm } from '../../lib/geo.js';
import { computeCommission } from '../payments/ledger.service.js';
import { emitToAdminOps, emitToDriver, emitToRide, emitToUser } from '../../realtime/socket.js';
import { cancelOfferExpiration, scheduleOfferExpiration } from './queue.service.js';

export type RideStatus =
  | 'requested'
  | 'searching_for_driver'
  | 'driver_assigned'
  | 'driver_approaching'
  | 'driver_arrived'
  | 'waiting_for_passenger'
  | 'passenger_verified'
  | 'ride_in_progress'
  | 'ride_completed'
  | 'payment_pending'
  | 'paid'
  | 'cancelled'
  | 'no_driver_available'
  | 'disputed';

export const VALID_STATUS_TRANSITIONS: Record<RideStatus, RideStatus[]> = {
  requested: ['searching_for_driver', 'cancelled'],
  searching_for_driver: ['driver_assigned', 'no_driver_available', 'cancelled'],
  driver_assigned: ['driver_approaching', 'driver_arrived', 'searching_for_driver', 'cancelled'],
  driver_approaching: ['driver_arrived', 'searching_for_driver', 'cancelled'],
  driver_arrived: ['waiting_for_passenger', 'passenger_verified', 'cancelled'],
  waiting_for_passenger: ['passenger_verified', 'cancelled'],
  passenger_verified: ['ride_in_progress', 'cancelled'],
  ride_in_progress: ['ride_completed', 'disputed'],
  ride_completed: ['payment_pending', 'paid', 'disputed'],
  payment_pending: ['paid', 'disputed'],
  paid: ['disputed'],
  cancelled: [],
  no_driver_available: ['searching_for_driver', 'cancelled'],
  disputed: ['paid', 'cancelled']
};

export function assertValidTransition(from: RideStatus, to: RideStatus): void {
  const allowed = VALID_STATUS_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new Error(`Invalid ride status transition: ${from} -> ${to}`);
  }
}

export function transitionRideStatus(params: {
  rideId: string;
  toStatus: RideStatus;
  actorUserId?: string;
  note?: string;
}): void {
  const db = getDb();
  const ride = db.prepare('SELECT status, customer_user_id, driver_user_id FROM rides WHERE id = ?').get(params.rideId) as
    | { status: RideStatus; customer_user_id: string; driver_user_id: string | null }
    | undefined;
  if (!ride) throw new Error('Ride not found');

  assertValidTransition(ride.status, params.toStatus);

  db.prepare(`UPDATE rides SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(params.toStatus, params.rideId);
  db.prepare(
    `INSERT INTO ride_status_events (id, ride_id, from_status, to_status, actor_user_id, note)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(uuid(), params.rideId, ride.status, params.toStatus, params.actorUserId || null, params.note || null);

  emitToRide(params.rideId, 'ride:status', {
    rideId: params.rideId,
    fromStatus: ride.status,
    toStatus: params.toStatus,
    note: params.note,
    timestamp: new Date().toISOString()
  });
  emitToUser(ride.customer_user_id, 'ride:status', {
    rideId: params.rideId,
    status: params.toStatus
  });
}

export interface EligibleDriverCandidate {
  driverUserId: string;
  fullName: string;
  vehicleId: string;
  fleetPartnerId: string | null;
  distanceKm: number;
  etaMinutes: number;
  score: number;
}

const STALE_LOCATION_MS = Number(process.env.STALE_LOCATION_MS || 120_000);

/**
 * Finds all eligible nearby drivers satisfying EVERY Section 43 condition:
 * - Approved driver account & active user
 * - Operating model enabled
 * - Online & available with no conflicting active trip
 * - Valid non-expired vehicle & driver documents
 * - Appropriate vehicle category
 * - Fresh (non-stale) location update within radius
 * - Outstanding cash commission within configured limit
 */
export function findEligibleDrivers(params: {
  city: string;
  categoryCode: string;
  pickupLat: number;
  pickupLng: number;
  maxRadiusKm: number;
  excludeDriverIds?: string[];
}): EligibleDriverCandidate[] {
  const db = getDb();
  const today = new Date().toISOString().slice(0, 10);
  const excludeSet = new Set(params.excludeDriverIds || []);

  const rows = db
    .prepare(
      `SELECT
         u.id AS driver_user_id,
         u.full_name,
         dp.operating_model,
         dp.fleet_partner_id,
         dp.drivers_license_expiry,
         dp.commission_balance_limit_ngn,
         v.id AS vehicle_id,
         v.category_codes,
         v.insurance_expiry,
         v.registration_expiry,
         da.last_lat,
         da.last_lng,
         da.last_location_at,
         da.location_stale,
         da.idle_since,
         COALESCE(dbal.outstanding_commission_ngn, 0) AS outstanding_commission_ngn
       FROM users u
       JOIN driver_profiles dp ON dp.user_id = u.id
       JOIN operating_models om ON om.code = dp.operating_model AND om.enabled = 1
       JOIN driver_availability da ON da.driver_user_id = u.id
       JOIN vehicles v ON v.driver_user_id = u.id AND v.status = 'approved'
       LEFT JOIN driver_balances dbal ON dbal.driver_user_id = u.id
       WHERE u.role = 'driver'
         AND u.status = 'active'
         AND dp.onboarding_status = 'approved'
         AND da.is_online = 1
         AND da.is_available = 1
         AND da.current_ride_id IS NULL
         AND da.city = ?
         AND da.last_lat IS NOT NULL
         AND da.last_lng IS NOT NULL`
    )
    .all(params.city) as Array<{
      driver_user_id: string;
      full_name: string;
      operating_model: string;
      fleet_partner_id: string | null;
      drivers_license_expiry: string | null;
      commission_balance_limit_ngn: number;
      vehicle_id: string;
      category_codes: string;
      insurance_expiry: string | null;
      registration_expiry: string | null;
      last_lat: number;
      last_lng: number;
      last_location_at: string | null;
      location_stale: number;
      idle_since: string | null;
      outstanding_commission_ngn: number;
    }>;

  const candidates: EligibleDriverCandidate[] = [];
  const now = Date.now();

  for (const r of rows) {
    if (excludeSet.has(r.driver_user_id)) continue;

    // Document expiry validation
    if (r.drivers_license_expiry && r.drivers_license_expiry < today) continue;
    if (r.insurance_expiry && r.insurance_expiry < today) continue;
    if (r.registration_expiry && r.registration_expiry < today) continue;

    // Commission limit check (Section 52)
    if (r.outstanding_commission_ngn > r.commission_balance_limit_ngn) continue;

    // Stale location check (Section 43 & 47)
    if (r.location_stale === 1 || !r.last_location_at) continue;
    if (now - Date.parse(r.last_location_at) > STALE_LOCATION_MS) continue;

    // Category match
    const cats = JSON.parse(r.category_codes || '[]') as string[];
    if (!cats.includes(params.categoryCode)) continue;

    // Conflicting active trip double-check
    const activeTrip = db
      .prepare(
        `SELECT id FROM rides
         WHERE driver_user_id = ?
           AND status IN ('driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress')
         LIMIT 1`
      )
      .get(r.driver_user_id);
    if (activeTrip) continue;

    const distanceKm = Number(
      haversineKm({ lat: r.last_lat, lng: r.last_lng }, { lat: params.pickupLat, lng: params.pickupLng }).toFixed(2)
    );
    if (distanceKm > params.maxRadiusKm) continue;

    const etaMinutes = estimateDurationMinutes(distanceKm);
    const idleMins = r.idle_since ? Math.min(60, (now - Date.parse(r.idle_since)) / 60_000) : 0;
    // Lower score is better: prioritize proximity/ETA, slightly reward longer idle drivers
    const score = distanceKm * 2 + etaMinutes * 0.5 - idleMins * 0.05;

    candidates.push({
      driverUserId: r.driver_user_id,
      fullName: r.full_name,
      vehicleId: r.vehicle_id,
      fleetPartnerId: r.fleet_partner_id,
      distanceKm,
      etaMinutes,
      score
    });
  }

  return candidates.sort((a, b) => a.score - b.score);
}

/**
 * Dispatches offers for a ride using expanding radius (3km -> 6km -> 12km -> 20km).
 * If no eligible drivers exist, transitions ride to `no_driver_available`.
 */
export function dispatchRideOffers(rideId: string, offerCountdownSecs = 30): {
  dispatched: boolean;
  offersCount: number;
  radiusUsedKm: number;
} {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId) as
    | {
        id: string;
        city: string;
        category_code: string;
        status: RideStatus;
        estimated_fare_ngn: number;
        customer_user_id: string;
      }
    | undefined;
  if (!ride) throw new Error('Ride not found');

  const pickup = db
    .prepare(`SELECT lat, lng, address FROM ride_stops WHERE ride_id = ? AND stop_type = 'pickup' ORDER BY stop_order ASC LIMIT 1`)
    .get(rideId) as { lat: number; lng: number; address: string } | undefined;
  if (!pickup) throw new Error('Ride has no pickup stop');

  // Exclude drivers who already declined or expired for this ride
  const previousDrivers = (
    db
      .prepare(`SELECT driver_user_id FROM ride_offers WHERE ride_id = ? AND status IN ('declined','expired','pending')`)
      .all(rideId) as Array<{ driver_user_id: string }>
  ).map((d) => d.driver_user_id);

  if (ride.status === 'requested') {
    transitionRideStatus({ rideId, toStatus: 'searching_for_driver', note: 'Automated dispatch started' });
  }

  const radii = [3, 6, 12, 20];
  let chosen: EligibleDriverCandidate[] = [];
  let radiusUsed = radii[radii.length - 1];

  for (const r of radii) {
    const found = findEligibleDrivers({
      city: ride.city,
      categoryCode: ride.category_code,
      pickupLat: pickup.lat,
      pickupLng: pickup.lng,
      maxRadiusKm: r,
      excludeDriverIds: previousDrivers
    });
    if (found.length > 0) {
      chosen = found.slice(0, 3); // Broadcast to top 3 closest eligible drivers; atomic accept guarantees only 1 wins
      radiusUsed = r;
      break;
    }
  }

  if (chosen.length === 0) {
    const current = db.prepare('SELECT status FROM rides WHERE id = ?').get(rideId) as { status: RideStatus };
    if (current.status === 'searching_for_driver') {
      transitionRideStatus({
        rideId,
        toStatus: 'no_driver_available',
        note: 'No eligible nearby drivers found within maximum search radius'
      });
    }
    return { dispatched: false, offersCount: 0, radiusUsedKm: radiusUsed };
  }

  const expiresAt = new Date(Date.now() + offerCountdownSecs * 1000).toISOString();
  const insertOffer = db.prepare(
    `INSERT INTO ride_offers (id, ride_id, driver_user_id, status, pickup_distance_km, eta_minutes, estimated_driver_earnings_ngn, expires_at)
     VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)`
  );

  for (const cand of chosen) {
    const offerId = uuid();
    const estSplit = computeCommission({
      grossFare: ride.estimated_fare_ngn,
      city: ride.city,
      categoryCode: ride.category_code,
      driverUserId: cand.driverUserId,
      fleetPartnerId: cand.fleetPartnerId
    });
    insertOffer.run(offerId, rideId, cand.driverUserId, cand.distanceKm, cand.etaMinutes, estSplit.driverEarnings, expiresAt);

    emitToDriver(cand.driverUserId, 'ride:offer', {
      offerId,
      rideId,
      pickupAddress: pickup.address,
      pickupDistanceKm: cand.distanceKm,
      etaMinutes: cand.etaMinutes,
      categoryCode: ride.category_code,
      estimatedDriverEarnings: estSplit.driverEarnings,
      expiresAt,
      countdownSeconds: offerCountdownSecs
    });
  }

  scheduleOfferExpiration(rideId, offerCountdownSecs);
  return { dispatched: true, offersCount: chosen.length, radiusUsedKm: radiusUsed };
}

/**
 * Atomic driver acceptance (Section 43 & 66).
 * Uses BEGIN IMMEDIATE + conditional UPDATE so ONLY ONE driver can ever win a ride.
 */
export function acceptRideOffer(offerId: string, driverUserId: string) {
  const db = getDb();

  // Verify driver is approved and has no active trip
  const profile = db
    .prepare('SELECT onboarding_status, fleet_partner_id FROM driver_profiles WHERE user_id = ?')
    .get(driverUserId) as { onboarding_status: string; fleet_partner_id: string | null } | undefined;
  if (!profile || profile.onboarding_status !== 'approved') {
    throw new Error('Only approved drivers can accept ride requests');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const offer = db
      .prepare('SELECT * FROM ride_offers WHERE id = ? AND driver_user_id = ?')
      .get(offerId, driverUserId) as
      | { id: string; ride_id: string; status: string; expires_at: string }
      | undefined;

    if (!offer) throw new Error('Ride offer not found');
    if (offer.status !== 'pending') throw new Error(`Offer is no longer pending (${offer.status})`);
    if (Date.parse(offer.expires_at) < Date.now()) {
      db.prepare(`UPDATE ride_offers SET status = 'expired', responded_at = datetime('now') WHERE id = ?`).run(offerId);
      db.exec('COMMIT');
    cancelOfferExpiration(offer.ride_id);
      throw new Error('Ride offer has expired');
    }

    // Prevent conflicting overlapping assignment
    const conflictingRide = db
      .prepare(
        `SELECT id FROM rides
         WHERE driver_user_id = ?
           AND status IN ('driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress')
         LIMIT 1`
      )
      .get(driverUserId);
    if (conflictingRide) {
      throw new Error('Driver already has an active conflicting ride');
    }

    const vehicle = db
      .prepare(`SELECT id, fleet_partner_id FROM vehicles WHERE driver_user_id = ? AND status = 'approved' LIMIT 1`)
      .get(driverUserId) as { id: string; fleet_partner_id: string | null } | undefined;
    if (!vehicle) throw new Error('Driver has no approved vehicle');

    // Atomic conditional assignment on rides table
    const updateRes = db
      .prepare(
        `UPDATE rides
         SET driver_user_id = ?,
             vehicle_id = ?,
             fleet_partner_id = ?,
             status = 'driver_assigned',
             updated_at = datetime('now')
         WHERE id = ? AND driver_user_id IS NULL AND status IN ('requested', 'searching_for_driver')`
      )
      .run(driverUserId, vehicle.id, vehicle.fleet_partner_id || profile.fleet_partner_id, offer.ride_id);

    if (updateRes.changes === 0) {
      db.prepare(`UPDATE ride_offers SET status = 'cancelled', responded_at = datetime('now') WHERE id = ?`).run(offerId);
      db.exec('COMMIT');
    cancelOfferExpiration(offer.ride_id);
      throw new Error('Ride has already been assigned to another driver');
    }

    db.prepare(`UPDATE ride_offers SET status = 'accepted', responded_at = datetime('now') WHERE id = ?`).run(offerId);
    // Cancel competing offers for this ride
    db.prepare(`UPDATE ride_offers SET status = 'cancelled', responded_at = datetime('now') WHERE ride_id = ? AND id != ? AND status = 'pending'`).run(
      offer.ride_id,
      offerId
    );

    // Mark driver busy
    db.prepare(
      `UPDATE driver_availability
       SET is_available = 0, current_ride_id = ?, updated_at = datetime('now')
       WHERE driver_user_id = ?`
    ).run(offer.ride_id, driverUserId);

    db.prepare(
      `INSERT INTO ride_status_events (id, ride_id, from_status, to_status, actor_user_id, note)
       VALUES (?, ?, 'searching_for_driver', 'driver_assigned', ?, 'Driver accepted offer')`
    ).run(uuid(), offer.ride_id, driverUserId);

    db.exec('COMMIT');
    cancelOfferExpiration(offer.ride_id);

    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(offer.ride_id) as { customer_user_id: string };
    emitToRide(offer.ride_id, 'ride:status', { rideId: offer.ride_id, toStatus: 'driver_assigned', driverUserId });
    emitToUser(ride.customer_user_id, 'ride:assigned', { rideId: offer.ride_id, driverUserId });
    return ride;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back
    }
    throw err;
  }
}

export function declineRideOffer(offerId: string, driverUserId: string) {
  const db = getDb();
  const offer = db
    .prepare('SELECT * FROM ride_offers WHERE id = ? AND driver_user_id = ?')
    .get(offerId, driverUserId) as { id: string; ride_id: string; status: string } | undefined;
  if (!offer) throw new Error('Offer not found');
  if (offer.status !== 'pending') return { declined: false, status: offer.status };

  db.prepare(`UPDATE ride_offers SET status = 'declined', responded_at = datetime('now') WHERE id = ?`).run(offerId);

  // Check if any other pending offers exist; if not, re-dispatch to next eligible drivers
  const remaining = (
    db.prepare(`SELECT COUNT(*) as c FROM ride_offers WHERE ride_id = ? AND status = 'pending'`).get(offer.ride_id) as { c: number }
  ).c;

  if (remaining === 0) {
    const ride = db.prepare('SELECT status FROM rides WHERE id = ?').get(offer.ride_id) as { status: RideStatus } | undefined;
    if (ride && ride.status === 'searching_for_driver') {
      dispatchRideOffers(offer.ride_id);
    }
  }
  return { declined: true };
}

/**
 * Manual admin dispatch / reassignment (Section 43 & 57).
 */
export function manualAssignDriver(rideId: string, driverUserId: string, adminUserId: string) {
  const db = getDb();
  const profile = db
    .prepare('SELECT onboarding_status, fleet_partner_id FROM driver_profiles WHERE user_id = ?')
    .get(driverUserId) as { onboarding_status: string; fleet_partner_id: string | null } | undefined;
  if (!profile || profile.onboarding_status !== 'approved') {
    throw new Error('Target driver is not approved');
  }

  const vehicle = db
    .prepare(`SELECT id, fleet_partner_id FROM vehicles WHERE driver_user_id = ? AND status = 'approved' LIMIT 1`)
    .get(driverUserId) as { id: string; fleet_partner_id: string | null } | undefined;
  if (!vehicle) throw new Error('Target driver has no approved vehicle');

  const conflicting = db
    .prepare(
      `SELECT id FROM rides WHERE driver_user_id = ? AND id != ?
       AND status IN ('driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress')`
    )
    .get(driverUserId, rideId);
  if (conflicting) throw new Error('Target driver already has an active ride');

  const ride = db.prepare('SELECT status, driver_user_id, customer_user_id FROM rides WHERE id = ?').get(rideId) as
    | { status: RideStatus; driver_user_id: string | null; customer_user_id: string }
    | undefined;
  if (!ride) throw new Error('Ride not found');

  db.exec('BEGIN IMMEDIATE');
  try {
    // Release previous driver if reassigning
    if (ride.driver_user_id && ride.driver_user_id !== driverUserId) {
      db.prepare(`UPDATE driver_availability SET is_available = 1, current_ride_id = NULL WHERE driver_user_id = ?`).run(
        ride.driver_user_id
      );
    }

    db.prepare(
      `UPDATE rides
       SET driver_user_id = ?, vehicle_id = ?, fleet_partner_id = ?, status = 'driver_assigned', updated_at = datetime('now')
       WHERE id = ?`
    ).run(driverUserId, vehicle.id, vehicle.fleet_partner_id || profile.fleet_partner_id, rideId);

    db.prepare(
      `UPDATE driver_availability SET is_online = 1, is_available = 0, current_ride_id = ?, updated_at = datetime('now') WHERE driver_user_id = ?`
    ).run(rideId, driverUserId);

    db.prepare(
      `INSERT INTO ride_status_events (id, ride_id, from_status, to_status, actor_user_id, note)
       VALUES (?, ?, ?, 'driver_assigned', ?, 'Manually assigned by admin')`
    ).run(uuid(), rideId, ride.status, adminUserId);

    db.exec('COMMIT');
    cancelOfferExpiration(rideId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  emitToRide(rideId, 'ride:status', { rideId, toStatus: 'driver_assigned', driverUserId, manual: true });
  emitToDriver(driverUserId, 'ride:assigned', { rideId, manual: true });
  emitToUser(ride.customer_user_id, 'ride:assigned', { rideId, driverUserId });
  return db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId);
}

/**
 * Heartbeat & stale-location monitor (Section 48 & 66).
 * Marks stale drivers and moves idle stale drivers offline automatically.
 */
export function sweepStaleDrivers(maxAgeMs = STALE_LOCATION_MS): { staleCount: number; offlinedCount: number } {
  const db = getDb();
  const onlineDrivers = db
    .prepare('SELECT driver_user_id, current_ride_id, last_location_at, last_heartbeat_at FROM driver_availability WHERE is_online = 1')
    .all() as Array<{
      driver_user_id: string;
      current_ride_id: string | null;
      last_location_at: string | null;
      last_heartbeat_at: string | null;
    }>;

  const now = Date.now();
  let staleCount = 0;
  let offlinedCount = 0;

  for (const d of onlineDrivers) {
    const locTs = d.last_location_at ? Date.parse(d.last_location_at) : 0;
    const hbTs = d.last_heartbeat_at ? Date.parse(d.last_heartbeat_at) : 0;
    const isStale = now - locTs > maxAgeMs || now - hbTs > maxAgeMs;

    if (isStale) {
      staleCount++;
      if (!d.current_ride_id) {
        db.prepare(
          `UPDATE driver_availability SET location_stale = 1, is_online = 0, is_available = 0, updated_at = datetime('now') WHERE driver_user_id = ?`
        ).run(d.driver_user_id);
        offlinedCount++;
        emitToDriver(d.driver_user_id, 'driver:stale', { autoOffline: true, reason: 'Location/heartbeat became stale' });
      } else {
        db.prepare(`UPDATE driver_availability SET location_stale = 1, updated_at = datetime('now') WHERE driver_user_id = ?`).run(
          d.driver_user_id
        );
        emitToRide(d.current_ride_id, 'ride:driver_location_stale', {
          rideId: d.current_ride_id,
          driverUserId: d.driver_user_id,
          lastLocationAt: d.last_location_at
        });
      }
      emitToAdminOps('driver:stale', { driverUserId: d.driver_user_id, autoOffline: !d.current_ride_id });
    }
  }
  return { staleCount, offlinedCount };
}
