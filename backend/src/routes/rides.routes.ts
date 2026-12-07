import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { allowGuestOrAuth, getLoyaltySummary, optionalAuth, requireAuth } from '../modules/auth/auth.js';
import { calculateFareEstimate } from '../modules/pricing/pricing.service.js';
import { dispatchRideOffers, RideStatus, transitionRideStatus } from '../modules/dispatch/dispatch.service.js';
import { settleRidePayment } from '../modules/payments/ledger.service.js';
import { anonymiseCoordinate, CITY_LANDMARKS, haversineKm } from '../lib/geo.js';
import { emitToAdminOps, emitToDriver, emitToRide } from '../realtime/socket.js';

const stopSchema = z.object({
  address: z.string().min(2),
  lat: z.number(),
  lng: z.number(),
  stopType: z.enum(['pickup', 'intermediate', 'destination']).optional()
});

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function hydrateRide(rideId: string) {
  const db = getDb();
  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId) as Record<string, unknown> | undefined;
  if (!ride) return null;

  const stops = db.prepare('SELECT * FROM ride_stops WHERE ride_id = ? ORDER BY stop_order ASC').all(rideId);
  const events = db.prepare('SELECT * FROM ride_status_events WHERE ride_id = ? ORDER BY created_at ASC').all(rideId);
  const messages = db
    .prepare(
      `SELECT m.*, u.full_name as sender_name, u.role as sender_role
       FROM ride_messages m JOIN users u ON u.id = m.sender_user_id
       WHERE m.ride_id = ? ORDER BY m.created_at ASC`
    )
    .all(rideId);

  let driver: Record<string, unknown> | null = null;
  if (ride.driver_user_id) {
    driver = db
      .prepare(
        `SELECT u.id, u.full_name, u.phone, dp.rating_avg, dp.completed_rides,
                v.make, v.model, v.year, v.color, v.plate_number,
                da.last_lat, da.last_lng, da.last_accuracy_meters, da.last_location_at, da.location_stale
         FROM users u
         JOIN driver_profiles dp ON dp.user_id = u.id
         LEFT JOIN vehicles v ON v.id = ?
         LEFT JOIN driver_availability da ON da.driver_user_id = u.id
         WHERE u.id = ?`
      )
      .get(ride.vehicle_id as string | null, ride.driver_user_id as string) as Record<string, unknown> | null;
  }

  const parcel = db.prepare('SELECT * FROM parcel_deliveries WHERE ride_id = ?').get(rideId) || null;
  const scheduled = db.prepare('SELECT * FROM scheduled_rides WHERE ride_id = ?').get(rideId) || null;

  return { ...ride, stops, events, messages, driver, parcel, scheduled };
}

export function createRidesRouter(): Router {
  const router = Router();

  // Publicly safe anonymised nearby drivers & landmarks for map-first UX (Section 39 & 47)
  router.get('/nearby-drivers', (req, res) => {
    const city = String(req.query.city || 'Jos');
    const lat = Number(req.query.lat || (city === 'Abuja' ? 9.0765 : 9.9182));
    const lng = Number(req.query.lng || (city === 'Abuja' ? 7.4792 : 8.8895));
    const db = getDb();
    const rows = db
      .prepare(
        `SELECT da.last_lat, da.last_lng, v.category_codes
         FROM driver_availability da
         JOIN driver_profiles dp ON dp.user_id = da.driver_user_id AND dp.onboarding_status = 'approved'
         JOIN vehicles v ON v.driver_user_id = da.driver_user_id AND v.status = 'approved'
         WHERE da.city = ? AND da.is_online = 1 AND da.is_available = 1 AND da.location_stale = 0
           AND da.last_lat IS NOT NULL AND da.last_lng IS NOT NULL`
      )
      .all(city) as Array<{ last_lat: number; last_lng: number; category_codes: string }>;

    // Return ONLY anonymised positions (no driver IDs, names, or exact coordinates)
    const drivers = rows
      .filter((r) => haversineKm({ lat, lng }, { lat: r.last_lat, lng: r.last_lng }) <= 15)
      .map((r, idx) => ({
        anonId: `nearby-${idx + 1}`,
        ...anonymiseCoordinate(r.last_lat, r.last_lng),
        categories: JSON.parse(r.category_codes || '[]')
      }));

    res.json({ city, count: drivers.length, drivers, landmarks: CITY_LANDMARKS[city] || [] });
  });

  // Categories list
  router.get('/categories', (_req, res) => {
    const db = getDb();
    const categories = db.prepare('SELECT * FROM ride_categories WHERE active = 1 ORDER BY sort_order ASC').all();
    res.json({ categories });
  });

  // Loyalty summary ("10 Rides for 1 Free Ride" — registered accounts only)
  router.get('/loyalty', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({
        loyalty: {
          enrolled: false,
          isGuest: true,
          completedPaidRides: 0,
          stampsInCycle: 0,
          ridesUntilFreeRide: 10,
          freeRideCredits: 0
        }
      });
      return;
    }
    res.json({ loyalty: getLoyaltySummary(req.user.id) });
  });

  // Saved places (Section 39 & 49)
  router.get('/saved-places', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({ places: [] });
      return;
    }
    const db = getDb();
    const places = db.prepare('SELECT * FROM saved_places WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
    res.json({ places });
  });

  router.post('/saved-places', requireAuth, (req, res) => {
    const schema = z.object({
      label: z.string().min(1),
      address: z.string().min(2),
      city: z.string().default('Jos'),
      lat: z.number(),
      lng: z.number()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid saved place' });
      return;
    }
    const db = getDb();
    const id = uuid();
    db.prepare('INSERT INTO saved_places (id, user_id, label, address, city, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      id,
      req.user!.id,
      parsed.data.label,
      parsed.data.address,
      parsed.data.city,
      parsed.data.lat,
      parsed.data.lng
    );
    res.status(201).json({ place: db.prepare('SELECT * FROM saved_places WHERE id = ?').get(id) });
  });

  // POST /api/rides/estimate (Section 63 — open to guests & registered riders alike)
  router.post('/estimate', optionalAuth, (req, res) => {
    const schema = z.object({
      city: z.string().default('Jos'),
      categoryCode: z.string().optional(),
      stops: z.array(stopSchema).min(2),
      promoCode: z.string().optional(),
      isAirport: z.boolean().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid estimate request', details: parsed.error.flatten() });
      return;
    }
    try {
      const db = getDb();
      if (parsed.data.categoryCode) {
        const estimate = calculateFareEstimate({
          customerUserId: req.user?.id,
          city: parsed.data.city,
          categoryCode: parsed.data.categoryCode,
          stops: parsed.data.stops,
          promoCode: parsed.data.promoCode,
          isAirportOverride: parsed.data.isAirport
        });
        res.json({ estimate, estimates: [estimate] });
        return;
      }

      const activeCategories = db
        .prepare('SELECT code FROM ride_categories WHERE active = 1 ORDER BY sort_order ASC')
        .all() as Array<{ code: string }>;

      const estimates = [];
      for (const cat of activeCategories) {
        try {
          estimates.push(
            calculateFareEstimate({
              customerUserId: req.user?.id,
              city: parsed.data.city,
              categoryCode: cat.code,
              stops: parsed.data.stops,
              promoCode: parsed.data.promoCode,
              isAirportOverride: parsed.data.isAirport
            })
          );
        } catch {
          // skip categories without pricing rule in this city
        }
      }
      if (estimates.length === 0) {
        res.status(400).json({ error: 'No ride categories available for this route or location' });
        return;
      }
      res.json({ estimates });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/rides/request (Section 63 — works without registration; registered riders earn/redeem 10-for-1 free rides)
  router.post('/request', allowGuestOrAuth, (req, res) => {
    const schema = z.object({
      city: z.string().default('Jos'),
      categoryCode: z.string().default('economy'),
      serviceType: z.enum(['ride', 'airport', 'delivery', 'scheduled']).default('ride'),
      paymentMethod: z.enum(['cash', 'debit_card', 'bank_transfer', 'wallet', 'corporate', 'promo_credits']).default('cash'),
      stops: z.array(stopSchema).min(2),
      promoCode: z.string().optional(),
      redeemFreeRide: z.boolean().optional(),
      guestName: z.string().optional(),
      guestPhone: z.string().optional(),
      itineraryId: z.string().optional(),
      metadata: z.record(z.unknown()).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ride request', details: parsed.error.flatten() });
      return;
    }
    try {
      const db = getDb();
      let isFreeLoyaltyRide = false;
      if (parsed.data.redeemFreeRide) {
        if (req.user!.isGuest) {
          res.status(403).json({ error: 'Register a free Novara Rewards account to earn and redeem 10-for-1 free rides' });
          return;
        }
        const dec = db
          .prepare(`UPDATE users SET free_ride_credits = free_ride_credits - 1, updated_at = datetime('now') WHERE id = ? AND is_guest = 0 AND free_ride_credits >= 1`)
          .run(req.user!.id);
        if (dec.changes === 0) {
          res.status(400).json({ error: 'No free ride credits available yet (complete 10 paid rides to earn 1 free ride)' });
          return;
        }
        isFreeLoyaltyRide = true;
      }

      const estimate = calculateFareEstimate({
        customerUserId: req.user!.id,
        city: parsed.data.city,
        categoryCode: parsed.data.categoryCode,
        stops: parsed.data.stops,
        promoCode: parsed.data.promoCode,
        isAirportOverride: parsed.data.serviceType === 'airport'
      });

      const requestId = uuid();
      const rideId = uuid();
      const refCode = `NVR-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
      const pin = generatePin();
      const effectivePaymentMethod = isFreeLoyaltyRide ? 'promo_credits' : parsed.data.paymentMethod;
      const effectiveEstimatedFare = isFreeLoyaltyRide ? 0 : estimate.totalEstimated;
      const mergedMetadata = {
        ...(parsed.data.metadata || {}),
        ...(isFreeLoyaltyRide ? { originalEstimatedFare: estimate.totalEstimated, freeLoyaltyRide: true } : {})
      };

      db.prepare(
        `INSERT INTO ride_requests (id, customer_user_id, city, category_code, service_type, payment_method, promo_code, fare_estimate_id, status, itinerary_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?)`
      ).run(
        requestId,
        req.user!.id,
        parsed.data.city,
        parsed.data.categoryCode,
        parsed.data.serviceType,
        effectivePaymentMethod,
        parsed.data.promoCode || null,
        estimate.estimateId,
        parsed.data.itineraryId || null
      );

      db.prepare(
        `INSERT INTO rides (id, ride_request_id, reference_code, customer_user_id, city, category_code, service_type, status, verification_pin, payment_method, estimated_fare_ngn, is_free_loyalty_ride, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?)`
      ).run(
        rideId,
        requestId,
        refCode,
        req.user!.id,
        parsed.data.city,
        parsed.data.categoryCode,
        parsed.data.serviceType,
        pin,
        effectivePaymentMethod,
        effectiveEstimatedFare,
        isFreeLoyaltyRide ? 1 : 0,
        Object.keys(mergedMetadata).length > 0 ? JSON.stringify(mergedMetadata) : null
      );

      const insertStop = db.prepare(
        'INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      parsed.data.stops.forEach((s, idx) => {
        const stopType =
          s.stopType || (idx === 0 ? 'pickup' : idx === parsed.data.stops.length - 1 ? 'destination' : 'intermediate');
        insertStop.run(uuid(), rideId, idx, stopType, s.address, s.lat, s.lng);
      });

      db.prepare(
        `INSERT INTO ride_status_events (id, ride_id, from_status, to_status, actor_user_id, note)
         VALUES (?, ?, NULL, 'requested', ?, ?)`
      ).run(uuid(), rideId, req.user!.id, isFreeLoyaltyRide ? 'Customer requested ride (10-for-1 Free Loyalty Ride)' : 'Customer requested ride');

      const dispatchResult = dispatchRideOffers(rideId);
      // If no driver was available on a redeemed free ride, restore the credit immediately
      if (isFreeLoyaltyRide && !dispatchResult.dispatched) {
        db.prepare(`UPDATE users SET free_ride_credits = free_ride_credits + 1 WHERE id = ?`).run(req.user!.id);
      }
      emitToAdminOps('ride:created', { rideId, city: parsed.data.city, categoryCode: parsed.data.categoryCode });

      res.status(201).json({
        ride: hydrateRide(rideId),
        estimate: isFreeLoyaltyRide ? { ...estimate, discount: estimate.totalEstimated, totalEstimated: 0 } : estimate,
        dispatch: dispatchResult,
        loyalty: getLoyaltySummary(req.user!.id),
        ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/rides/schedule (Section 49 & 63 — works for guests & registered riders)
  router.post('/schedule', allowGuestOrAuth, (req, res) => {
    const schema = z.object({
      city: z.string().default('Jos'),
      categoryCode: z.string().default('scheduled'),
      paymentMethod: z.enum(['cash', 'debit_card', 'bank_transfer', 'wallet', 'corporate', 'promo_credits']).default('debit_card'),
      stops: z.array(stopSchema).min(2),
      scheduledFor: z.string().min(10),
      metadata: z.record(z.unknown()).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid scheduled ride request', details: parsed.error.flatten() });
      return;
    }
    try {
      const estimate = calculateFareEstimate({
        customerUserId: req.user!.id,
        city: parsed.data.city,
        categoryCode: parsed.data.categoryCode,
        stops: parsed.data.stops
      });
      const db = getDb();
      const requestId = uuid();
      const rideId = uuid();
      const refCode = `NVS-${Date.now().toString(36).toUpperCase()}`;
      const pin = generatePin();

      db.prepare(
        `INSERT INTO ride_requests (id, customer_user_id, city, category_code, service_type, payment_method, fare_estimate_id, status)
         VALUES (?, ?, ?, ?, 'scheduled', ?, ?, 'requested')`
      ).run(requestId, req.user!.id, parsed.data.city, parsed.data.categoryCode, parsed.data.paymentMethod, estimate.estimateId);

      db.prepare(
        `INSERT INTO rides (id, ride_request_id, reference_code, customer_user_id, city, category_code, service_type, status, verification_pin, payment_method, estimated_fare_ngn, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, 'scheduled', 'requested', ?, ?, ?, ?)`
      ).run(
        rideId,
        requestId,
        refCode,
        req.user!.id,
        parsed.data.city,
        parsed.data.categoryCode,
        pin,
        parsed.data.paymentMethod,
        estimate.totalEstimated,
        parsed.data.metadata ? JSON.stringify(parsed.data.metadata) : null
      );

      const insertStop = db.prepare(
        'INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      parsed.data.stops.forEach((s, idx) => {
        const stopType = idx === 0 ? 'pickup' : idx === parsed.data.stops.length - 1 ? 'destination' : 'intermediate';
        insertStop.run(uuid(), rideId, idx, stopType, s.address, s.lat, s.lng);
      });

      db.prepare(
        `INSERT INTO scheduled_rides (id, ride_id, scheduled_for, assignment_status) VALUES (?, ?, ?, 'booking_request')`
      ).run(uuid(), rideId, parsed.data.scheduledFor);

      res.status(201).json({
        ride: hydrateRide(rideId),
        estimate,
        notice: 'This is a scheduled booking request. Driver assignment is confirmed prior to pickup time.',
        ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // GET /api/rides/active (Section 63)
  router.get('/active', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({ ride: null });
      return;
    }
    const db = getDb();
    const active = db
      .prepare(
        `SELECT id FROM rides
         WHERE customer_user_id = ?
           AND status IN ('requested','searching_for_driver','driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress','ride_completed','payment_pending')
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(req.user.id) as { id: string } | undefined;

    res.json({ ride: active ? hydrateRide(active.id) : null });
  });

  // GET /api/rides/history (Section 63)
  router.get('/history', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({ rides: [] });
      return;
    }
    const db = getDb();
    const rows = db
      .prepare('SELECT id FROM rides WHERE customer_user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(req.user.id) as Array<{ id: string }>;
    res.json({ rides: rows.map((r) => hydrateRide(r.id)) });
  });

  // Public shared trip link (Section 49 & 54)
  router.get('/shared/:token', (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT id FROM rides WHERE share_token = ?').get(String(req.params.token)) as { id: string } | undefined;
    if (!ride) {
      res.status(404).json({ error: 'Shared ride link not found or expired' });
      return;
    }
    const hydrated = hydrateRide(ride.id);
    if (!hydrated) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    // Redact verification PIN and private payment details from public share link
    const { verification_pin: _pin, ...safeRide } = hydrated as Record<string, unknown>;
    res.json({ ride: safeRide });
  });

  // GET /api/rides/:id (Section 63)
  router.get('/:id', requireAuth, (req, res) => {
    const hydrated = hydrateRide(String(req.params.id));
    if (!hydrated) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    const r = hydrated as Record<string, unknown>;
    const allowed =
      req.user!.role === 'admin' ||
      req.user!.role === 'terminal_ops' ||
      r.customer_user_id === req.user!.id ||
      r.driver_user_id === req.user!.id;
    if (!allowed) {
      res.status(403).json({ error: 'Not authorized to view this ride' });
      return;
    }
    res.json({ ride: hydrated });
  });

  // POST /api/rides/:id/cancel (Section 53 & 63)
  router.post('/:id/cancel', requireAuth, (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(String(req.params.id)) as
      | {
          id: string;
          customer_user_id: string;
          driver_user_id: string | null;
          city: string;
          category_code: string;
          status: RideStatus;
          created_at: string;
        }
      | undefined;

    if (!ride) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    if (ride.customer_user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Not authorized to cancel this ride' });
      return;
    }

    const reason = String(req.body?.reason || 'Cancelled by customer');
    const rule = db
      .prepare('SELECT free_cancel_secs, cancellation_fee_ngn FROM ride_pricing_rules WHERE city = ? AND category_code = ? LIMIT 1')
      .get(ride.city, ride.category_code) as { free_cancel_secs: number; cancellation_fee_ngn: number } | undefined;

    const elapsedSecs = (Date.now() - Date.parse(ride.created_at + 'Z')) / 1000;
    const feeApplies =
      ['driver_assigned', 'driver_approaching', 'driver_arrived', 'waiting_for_passenger'].includes(ride.status) &&
      elapsedSecs > (rule?.free_cancel_secs ?? 120);
    const cancellationFee = feeApplies ? rule?.cancellation_fee_ngn ?? 500 : 0;

    try {
      transitionRideStatus({ rideId: ride.id, toStatus: 'cancelled', actorUserId: req.user!.id, note: reason });
      db.prepare(`UPDATE rides SET cancellation_fee_ngn = ?, cancellation_reason = ?, cancelled_by = ? WHERE id = ?`).run(
        cancellationFee,
        reason,
        req.user!.role,
        ride.id
      );
      if ((ride as unknown as { is_free_loyalty_ride?: number }).is_free_loyalty_ride === 1 && ride.status !== 'no_driver_available') {
        db.prepare(`UPDATE users SET free_ride_credits = free_ride_credits + 1 WHERE id = ?`).run(ride.customer_user_id);
      }
      if (ride.driver_user_id) {
        db.prepare(`UPDATE driver_availability SET is_available = 1, current_ride_id = NULL, idle_since = datetime('now') WHERE driver_user_id = ?`).run(
          ride.driver_user_id
        );
        emitToDriver(ride.driver_user_id, 'ride:cancelled', { rideId: ride.id, reason });
      }
      res.json({ ride: hydrateRide(ride.id), cancellationFee });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/rides/:id/pay — Verify & settle payment idempotently (Section 50 & 66)
  router.post('/:id/pay', requireAuth, (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(String(req.params.id)) as
      | { id: string; customer_user_id: string; driver_user_id: string | null; payment_method: string; final_fare_ngn: number | null; estimated_fare_ngn: number; status: RideStatus }
      | undefined;
    if (!ride) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    if (!['ride_completed', 'payment_pending', 'paid'].includes(ride.status)) {
      res.status(400).json({ error: `Ride cannot be paid in status ${ride.status}` });
      return;
    }
    const paymentMethod = String(req.body?.paymentMethod || ride.payment_method);
    const paymentEventId = String(req.body?.paymentEventId || `evt-${ride.id}`);
    try {
      const result = settleRidePayment({
        rideId: ride.id,
        paymentEventId,
        paymentMethod,
        amountNgn: ride.final_fare_ngn || ride.estimated_fare_ngn
      });
      res.json({ settlement: result, ride: hydrateRide(ride.id) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/rides/:id/rate (Section 55 & 63 — verified completed rides only)
  router.post('/:id/rate', requireAuth, (req, res) => {
    const schema = z.object({
      stars: z.number().int().min(1).max(5),
      categories: z.array(z.string()).default([]),
      comment: z.string().max(500).optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Stars (1-5) required' });
      return;
    }
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(String(req.params.id)) as
      | { id: string; status: RideStatus; customer_user_id: string; driver_user_id: string | null }
      | undefined;
    if (!ride) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    if (!['ride_completed', 'payment_pending', 'paid'].includes(ride.status)) {
      res.status(400).json({ error: 'Only verified completed rides can be rated' });
      return;
    }
    if (!ride.driver_user_id) {
      res.status(400).json({ error: 'Ride has no assigned driver' });
      return;
    }

    const isCustomer = ride.customer_user_id === req.user!.id;
    const isDriver = ride.driver_user_id === req.user!.id;
    if (!isCustomer && !isDriver) {
      res.status(403).json({ error: 'Only ride participants can submit ratings' });
      return;
    }

    const raterRole = isCustomer ? 'customer' : 'driver';
    const rateeId = isCustomer ? ride.driver_user_id : ride.customer_user_id;

    try {
      db.prepare(
        `INSERT INTO ride_ratings (id, ride_id, rater_user_id, ratee_user_id, rater_role, stars, categories_json, comment)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(uuid(), ride.id, req.user!.id, rateeId, raterRole, parsed.data.stars, JSON.stringify(parsed.data.categories), parsed.data.comment || null);

      if (isCustomer) {
        const agg = db
          .prepare(`SELECT AVG(stars) as avg_stars, COUNT(*) as cnt FROM ride_ratings WHERE ratee_user_id = ? AND rater_role = 'customer'`)
          .get(ride.driver_user_id) as { avg_stars: number; cnt: number };
        db.prepare('UPDATE driver_profiles SET rating_avg = ?, rating_count = ? WHERE user_id = ?').run(
          Number((agg.avg_stars || 5).toFixed(2)),
          agg.cnt,
          ride.driver_user_id
        );
      }

      res.status(201).json({ rated: true, stars: parsed.data.stars });
    } catch {
      res.status(409).json({ error: 'You have already rated this ride' });
    }
  });

  // POST /api/rides/:id/share (Section 49, 54 & 63)
  router.post('/:id/share', requireAuth, (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT id, customer_user_id, share_token FROM rides WHERE id = ?').get(String(req.params.id)) as
      | { id: string; customer_user_id: string; share_token: string | null }
      | undefined;
    if (!ride || ride.customer_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    const token = ride.share_token || uuid().replace(/-/g, '').slice(0, 16);
    if (!ride.share_token) {
      db.prepare('UPDATE rides SET share_token = ? WHERE id = ?').run(token, ride.id);
    }
    res.json({ shareToken: token, sharePath: `/api/rides/shared/${token}` });
  });

  // In-app messaging (Section 49 & 54)
  router.post('/:id/messages', requireAuth, (req, res) => {
    const body = String(req.body?.body || '').trim();
    if (!body) {
      res.status(400).json({ error: 'Message body is required' });
      return;
    }
    const db = getDb();
    const ride = db.prepare('SELECT id, customer_user_id, driver_user_id FROM rides WHERE id = ?').get(String(req.params.id)) as
      | { id: string; customer_user_id: string; driver_user_id: string | null }
      | undefined;
    if (!ride || (ride.customer_user_id !== req.user!.id && ride.driver_user_id !== req.user!.id)) {
      res.status(403).json({ error: 'Not a participant on this ride' });
      return;
    }
    const msgId = uuid();
    db.prepare('INSERT INTO ride_messages (id, ride_id, sender_user_id, body) VALUES (?, ?, ?, ?)').run(
      msgId,
      ride.id,
      req.user!.id,
      body
    );
    const msg = { id: msgId, rideId: ride.id, senderUserId: req.user!.id, senderName: req.user!.fullName, body, createdAt: new Date().toISOString() };
    emitToRide(ride.id, 'ride:message', msg);
    res.status(201).json({ message: msg });
  });

  // Safety incident / SOS / Lost item reporting (Section 49 & 54)
  router.post('/:id/incidents', requireAuth, (req, res) => {
    const schema = z.object({
      incidentType: z.string().min(2),
      severity: z.enum(['low', 'medium', 'high', 'emergency']).default('medium'),
      description: z.string().min(3),
      lat: z.number().optional(),
      lng: z.number().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid incident report' });
      return;
    }
    const db = getDb();
    const id = uuid();
    db.prepare(
      `INSERT INTO ride_incidents (id, ride_id, reporter_user_id, incident_type, severity, description, location_lat, location_lng)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      String(req.params.id),
      req.user!.id,
      parsed.data.incidentType,
      parsed.data.severity,
      parsed.data.description,
      parsed.data.lat ?? null,
      parsed.data.lng ?? null
    );
    emitToAdminOps('incident:reported', { id, rideId: String(req.params.id), severity: parsed.data.severity });
    res.status(201).json({ incident: db.prepare('SELECT * FROM ride_incidents WHERE id = ?').get(id) });
  });

  return router;
}
