import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../modules/auth/auth.js';
import {
  acceptRideOffer,
  declineRideOffer,
  dispatchRideOffers,
  RideStatus,
  sweepStaleDrivers,
  transitionRideStatus
} from '../modules/dispatch/dispatch.service.js';
import { calculateFinalFare } from '../modules/pricing/pricing.service.js';
import { requestDriverPayout, settleRidePayment } from '../modules/payments/ledger.service.js';
import { validateLocationUpdate } from '../lib/geo.js';
import { emitToAdminOps, emitToRide, emitToUser } from '../realtime/socket.js';
import { createSignedDownloadUrl, readPrivateDocument, savePrivateDocument, verifySignedDownload } from '../modules/storage/storage.service.js';

export function createDriverRouter(): Router {
  const router = Router();

  // Signed private document download (no auth header required when valid HMAC sig & expiry provided)
  router.get('/documents/:docId/download', (req, res) => {
    const docId = String(req.params.docId);
    const exp = String(req.query.exp || '');
    const sig = String(req.query.sig || '');
    if (!verifySignedDownload(docId, exp, sig)) {
      res.status(403).json({ error: 'Invalid or expired document download signature' });
      return;
    }
    const doc = getDb().prepare('SELECT storage_key, file_name FROM driver_documents WHERE id = ?').get(docId) as
      | { storage_key: string; file_name: string }
      | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    const content = readPrivateDocument(doc.storage_key);
    if (!content) {
      res.status(404).json({ error: 'Stored document binary not found' });
      return;
    }
    res.setHeader('Content-Disposition', `attachment; filename="${doc.file_name}"`);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(content);
  });

  router.use(requireAuth, requireRole('driver', 'admin'));

  // Driver dashboard & active ride recovery (Section 45 & 48)
  router.get('/dashboard', (req, res) => {
    const db = getDb();
    const uid = req.user!.id;
    const profile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(uid);
    const availability = db.prepare('SELECT * FROM driver_availability WHERE driver_user_id = ?').get(uid);
    const vehicle = db.prepare('SELECT * FROM vehicles WHERE driver_user_id = ? ORDER BY created_at DESC LIMIT 1').get(uid);
    const balance = db.prepare('SELECT * FROM driver_balances WHERE driver_user_id = ?').get(uid);
    const documents = db.prepare('SELECT id, doc_type, file_name, expiry_date, verification_status, review_notes, uploaded_at FROM driver_documents WHERE driver_user_id = ?').all(uid);

    const activeRide = db
      .prepare(
        `SELECT * FROM rides
         WHERE driver_user_id = ?
           AND status IN ('driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress','ride_completed','payment_pending')
         ORDER BY updated_at DESC LIMIT 1`
      )
      .get(uid) as Record<string, unknown> | undefined;

    let activeRideFull = null;
    if (activeRide) {
      const stops = db.prepare('SELECT * FROM ride_stops WHERE ride_id = ? ORDER BY stop_order ASC').all(activeRide.id as string);
      const customer = db.prepare('SELECT id, full_name, phone FROM users WHERE id = ?').get(activeRide.customer_user_id as string);
      const parcel = db.prepare('SELECT * FROM parcel_deliveries WHERE ride_id = ?').get(activeRide.id as string) || null;
      activeRideFull = { ...activeRide, stops, customer, parcel };
    }

    const todayEarnings = (
      db
        .prepare(
          `SELECT COALESCE(SUM(driver_earnings_ngn), 0) as total, COUNT(*) as count
           FROM rides
           WHERE driver_user_id = ? AND status IN ('ride_completed','payment_pending','paid')
             AND date(updated_at) = date('now')`
        )
        .get(uid) as { total: number; count: number }
    );

    // Document expiry alerts (within 30 days or expired)
    const soon = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    const expiryAlerts = (documents as Array<{ doc_type: string; expiry_date: string | null }>).filter(
      (d) => d.expiry_date && d.expiry_date <= soon
    );

    res.json({
      profile,
      availability,
      vehicle,
      balance,
      documents,
      expiryAlerts,
      activeRide: activeRideFull,
      todayEarnings: todayEarnings.total,
      todayCompletedRides: todayEarnings.count
    });
  });

  // Driver onboarding submission (Section 44)
  router.post('/onboarding', (req, res) => {
    const schema = z.object({
      operatingModel: z.enum(['novara_owned', 'independent_driver', 'third_party_fleet']).default('independent_driver'),
      residentialAddress: z.string().min(3),
      governmentIdNumber: z.string().min(4),
      driversLicenseNumber: z.string().min(4),
      driversLicenseExpiry: z.string().min(8),
      bankName: z.string().min(2),
      bankAccountNumber: z.string().min(6),
      bankAccountName: z.string().min(2),
      emergencyContactName: z.string().min(2),
      emergencyContactPhone: z.string().min(7),
      preferredCity: z.string().default('Jos'),
      vehicle: z
        .object({
          plateNumber: z.string().min(3),
          make: z.string().min(2),
          model: z.string().min(1),
          year: z.number().int().min(1995),
          color: z.string().min(2),
          seats: z.number().int().min(2).max(18).default(4),
          categoryCodes: z.array(z.string()).default(['economy']),
          insuranceExpiry: z.string().min(8),
          registrationExpiry: z.string().min(8)
        })
        .optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid onboarding submission', details: parsed.error.flatten() });
      return;
    }
    const db = getDb();
    const uid = req.user!.id;
    const d = parsed.data;

    db.prepare(
      `INSERT INTO driver_profiles
       (user_id, operating_model, residential_address, government_id_number, drivers_license_number, drivers_license_expiry, bank_name, bank_account_number, bank_account_name, emergency_contact_name, emergency_contact_phone, preferred_city, onboarding_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'under_review')
       ON CONFLICT(user_id) DO UPDATE SET
         operating_model = excluded.operating_model,
         residential_address = excluded.residential_address,
         government_id_number = excluded.government_id_number,
         drivers_license_number = excluded.drivers_license_number,
         drivers_license_expiry = excluded.drivers_license_expiry,
         bank_name = excluded.bank_name,
         bank_account_number = excluded.bank_account_number,
         bank_account_name = excluded.bank_account_name,
         emergency_contact_name = excluded.emergency_contact_name,
         emergency_contact_phone = excluded.emergency_contact_phone,
         preferred_city = excluded.preferred_city,
         onboarding_status = CASE WHEN driver_profiles.onboarding_status = 'approved' THEN 'approved' ELSE 'under_review' END,
         updated_at = datetime('now')`
    ).run(
      uid,
      d.operatingModel,
      d.residentialAddress,
      d.governmentIdNumber,
      d.driversLicenseNumber,
      d.driversLicenseExpiry,
      d.bankName,
      d.bankAccountNumber,
      d.bankAccountName,
      d.emergencyContactName,
      d.emergencyContactPhone,
      d.preferredCity
    );

    if (d.vehicle) {
      const existingVeh = db.prepare('SELECT id FROM vehicles WHERE driver_user_id = ?').get(uid) as { id: string } | undefined;
      if (existingVeh) {
        db.prepare(
          `UPDATE vehicles SET plate_number = ?, make = ?, model = ?, year = ?, color = ?, seats = ?, category_codes = ?, insurance_expiry = ?, registration_expiry = ? WHERE id = ?`
        ).run(
          d.vehicle.plateNumber,
          d.vehicle.make,
          d.vehicle.model,
          d.vehicle.year,
          d.vehicle.color,
          d.vehicle.seats,
          JSON.stringify(d.vehicle.categoryCodes),
          d.vehicle.insuranceExpiry,
          d.vehicle.registrationExpiry,
          existingVeh.id
        );
      } else {
        db.prepare(
          `INSERT INTO vehicles (id, driver_user_id, operating_model, plate_number, make, model, year, color, seats, category_codes, status, insurance_expiry, registration_expiry)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?)`
        ).run(
          uuid(),
          uid,
          d.operatingModel,
          d.vehicle.plateNumber,
          d.vehicle.make,
          d.vehicle.model,
          d.vehicle.year,
          d.vehicle.color,
          d.vehicle.seats,
          JSON.stringify(d.vehicle.categoryCodes),
          d.vehicle.insuranceExpiry,
          d.vehicle.registrationExpiry
        );
      }
    }

    res.json({ profile: db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(uid) });
  });

  // Private document upload (Section 44 & 66 — never publicly accessible)
  router.post('/documents', (req, res) => {
    const schema = z.object({
      docType: z.enum([
        'profile_photo',
        'government_id',
        'drivers_license',
        'vehicle_registration',
        'vehicle_insurance',
        'vehicle_photo'
      ]),
      fileName: z.string().min(2),
      expiryDate: z.string().optional(),
      contentBase64: z.string().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid document metadata' });
      return;
    }
    const db = getDb();
    const id = uuid();
    const saved = savePrivateDocument({
      driverUserId: req.user!.id,
      docId: id,
      fileName: parsed.data.fileName,
      contentBase64: parsed.data.contentBase64
    });
    db.prepare(
      `INSERT INTO driver_documents (id, driver_user_id, doc_type, storage_key, file_name, expiry_date, verification_status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`
    ).run(id, req.user!.id, parsed.data.docType, saved.storageKey, parsed.data.fileName, parsed.data.expiryDate || null);

    res.status(201).json({
      document: db.prepare('SELECT * FROM driver_documents WHERE id = ?').get(id),
      signedDownload: createSignedDownloadUrl(id)
    });
  });

  // Restricted document retrieval (only owner driver or admin)
  router.get('/documents/:docId', (req, res) => {
    const db = getDb();
    const doc = db.prepare('SELECT * FROM driver_documents WHERE id = ?').get(req.params.docId) as
      | { id: string; driver_user_id: string }
      | undefined;
    if (!doc) {
      res.status(404).json({ error: 'Document not found' });
      return;
    }
    if (doc.driver_user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Sensitive driver documents are restricted' });
      return;
    }
    res.json({ document: doc, signedDownload: createSignedDownloadUrl(doc.id) });
  });

  // POST /api/driver/online (Section 63)
  router.post('/online', (req, res) => {
    const db = getDb();
    const uid = req.user!.id;
    const profile = db
      .prepare('SELECT onboarding_status, preferred_city, commission_balance_limit_ngn FROM driver_profiles WHERE user_id = ?')
      .get(uid) as { onboarding_status: string; preferred_city: string; commission_balance_limit_ngn: number } | undefined;

    if (!profile || profile.onboarding_status !== 'approved') {
      res.status(403).json({ error: 'Driver account must be approved before going online' });
      return;
    }

    const bal = db.prepare('SELECT outstanding_commission_ngn FROM driver_balances WHERE driver_user_id = ?').get(uid) as
      | { outstanding_commission_ngn: number }
      | undefined;
    if (bal && bal.outstanding_commission_ngn > profile.commission_balance_limit_ngn) {
      res.status(403).json({
        error: `Outstanding cash commission (₦${bal.outstanding_commission_ngn}) exceeds limit (₦${profile.commission_balance_limit_ngn}). Please settle balance.`
      });
      return;
    }

    const city = String(req.body?.city || profile.preferred_city || 'Jos');
    const lat = typeof req.body?.lat === 'number' ? req.body.lat : null;
    const lng = typeof req.body?.lng === 'number' ? req.body.lng : null;
    const accuracyMeters = typeof req.body?.accuracyMeters === 'number' ? req.body.accuracyMeters : 15;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO driver_availability (driver_user_id, is_online, is_available, city, last_lat, last_lng, last_accuracy_meters, last_heartbeat_at, last_location_at, location_stale, idle_since)
       VALUES (?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(driver_user_id) DO UPDATE SET
         is_online = 1,
         is_available = CASE WHEN current_ride_id IS NULL THEN 1 ELSE 0 END,
         city = excluded.city,
         last_lat = COALESCE(excluded.last_lat, driver_availability.last_lat),
         last_lng = COALESCE(excluded.last_lng, driver_availability.last_lng),
         last_accuracy_meters = excluded.last_accuracy_meters,
         last_heartbeat_at = excluded.last_heartbeat_at,
         last_location_at = CASE WHEN excluded.last_lat IS NOT NULL THEN excluded.last_location_at ELSE driver_availability.last_location_at END,
         location_stale = CASE WHEN excluded.last_lat IS NOT NULL THEN 0 ELSE driver_availability.location_stale END,
         idle_since = COALESCE(driver_availability.idle_since, excluded.idle_since),
         updated_at = datetime('now')`
    ).run(uid, city, lat, lng, accuracyMeters, nowIso, lat !== null ? nowIso : null, lat !== null ? 0 : 1, nowIso);

    res.json({ availability: db.prepare('SELECT * FROM driver_availability WHERE driver_user_id = ?').get(uid) });
  });

  // POST /api/driver/offline (Section 47 & 63 — stops tracking)
  router.post('/offline', (req, res) => {
    const db = getDb();
    const uid = req.user!.id;
    const avail = db.prepare('SELECT current_ride_id FROM driver_availability WHERE driver_user_id = ?').get(uid) as
      | { current_ride_id: string | null }
      | undefined;
    if (avail?.current_ride_id) {
      res.status(400).json({ error: 'Complete or cancel your active ride before going offline' });
      return;
    }
    db.prepare(
      `UPDATE driver_availability SET is_online = 0, is_available = 0, updated_at = datetime('now') WHERE driver_user_id = ?`
    ).run(uid);
    res.json({ online: false, trackingStopped: true });
  });

  // POST /api/driver/location (Section 47 & 63)
  router.post('/location', (req, res) => {
    const schema = z.object({
      lat: z.number(),
      lng: z.number(),
      accuracyMeters: z.number().default(15),
      heading: z.number().optional(),
      speedMps: z.number().optional(),
      recordedAt: z.string().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid location payload' });
      return;
    }

    const db = getDb();
    const uid = req.user!.id;
    const avail = db.prepare('SELECT is_online, current_ride_id FROM driver_availability WHERE driver_user_id = ?').get(uid) as
      | { is_online: number; current_ride_id: string | null }
      | undefined;

    if (!avail || (avail.is_online === 0 && !avail.current_ride_id)) {
      res.status(400).json({ error: 'Location collection rejected while driver is offline' });
      return;
    }

    const check = validateLocationUpdate({
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      accuracyMeters: parsed.data.accuracyMeters,
      recordedAt: parsed.data.recordedAt
    });
    if (!check.valid) {
      res.status(400).json({ error: check.reason });
      return;
    }

    const nowIso = parsed.data.recordedAt || new Date().toISOString();
    db.prepare(
      `INSERT INTO driver_locations (id, driver_user_id, ride_id, lat, lng, accuracy_meters, heading, speed_mps, recorded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uuid(),
      uid,
      avail.current_ride_id,
      parsed.data.lat,
      parsed.data.lng,
      parsed.data.accuracyMeters,
      parsed.data.heading ?? null,
      parsed.data.speedMps ?? null,
      nowIso
    );

    db.prepare(
      `UPDATE driver_availability
       SET last_lat = ?, last_lng = ?, last_accuracy_meters = ?, last_location_at = ?, last_heartbeat_at = ?, location_stale = 0, updated_at = datetime('now')
       WHERE driver_user_id = ?`
    ).run(parsed.data.lat, parsed.data.lng, parsed.data.accuracyMeters, nowIso, nowIso, uid);

    // Broadcast live location ONLY to active ride room & admin ops
    if (avail.current_ride_id) {
      emitToRide(avail.current_ride_id, 'ride:location', {
        rideId: avail.current_ride_id,
        driverUserId: uid,
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        accuracyMeters: parsed.data.accuracyMeters,
        heading: parsed.data.heading,
        recordedAt: nowIso,
        stale: false
      });
    }
    emitToAdminOps('driver:location', {
      driverUserId: uid,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      rideId: avail.current_ride_id,
      recordedAt: nowIso
    });

    res.json({ accepted: true, recordedAt: nowIso });
  });

  // POST /api/driver/heartbeat (Section 48 & 63)
  router.post('/heartbeat', (req, res) => {
    const db = getDb();
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE driver_availability SET last_heartbeat_at = ?, updated_at = datetime('now') WHERE driver_user_id = ?`).run(
      nowIso,
      req.user!.id
    );
    const sweep = sweepStaleDrivers();
    res.json({ ok: true, serverTime: nowIso, sweep });
  });

  // GET /api/driver/ride-offers (Section 63)
  router.get('/ride-offers', (req, res) => {
    const db = getDb();
    const offers = db
      .prepare(
        `SELECT o.*, r.reference_code, r.city, r.category_code, r.service_type, r.payment_method, r.estimated_fare_ngn,
                (SELECT address FROM ride_stops WHERE ride_id = r.id AND stop_type = 'pickup' LIMIT 1) AS pickup_address,
                (SELECT address FROM ride_stops WHERE ride_id = r.id AND stop_type = 'destination' LIMIT 1) AS destination_address
         FROM ride_offers o
         JOIN rides r ON r.id = o.ride_id
         WHERE o.driver_user_id = ? AND o.status = 'pending' AND o.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         ORDER BY o.created_at DESC`
      )
      .all(req.user!.id);
    res.json({ offers });
  });

  // POST /api/driver/ride-offers/:id/accept (Section 43 & 63)
  router.post('/ride-offers/:id/accept', (req, res) => {
    try {
      const ride = acceptRideOffer(req.params.id, req.user!.id);
      res.json({ accepted: true, ride });
    } catch (err) {
      res.status(409).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/ride-offers/:id/decline (Section 43 & 63)
  router.post('/ride-offers/:id/decline', (req, res) => {
    try {
      const result = declineRideOffer(req.params.id, req.user!.id);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/rides/:id/arrived (Section 45, 46 & 63)
  router.post('/rides/:id/arrived', (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT id, driver_user_id, status FROM rides WHERE id = ?').get(req.params.id) as
      | { id: string; driver_user_id: string | null; status: RideStatus }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned ride not found' });
      return;
    }
    try {
      transitionRideStatus({ rideId: ride.id, toStatus: 'driver_arrived', actorUserId: req.user!.id, note: 'Driver arrived at pickup' });
      res.json({ status: 'driver_arrived' });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/rides/:id/verify-pin (Section 40, 45, 54 & 63)
  router.post('/rides/:id/verify-pin', (req, res) => {
    const pin = String(req.body?.pin || '').trim();
    const db = getDb();
    const ride = db.prepare('SELECT id, driver_user_id, verification_pin, status FROM rides WHERE id = ?').get(req.params.id) as
      | { id: string; driver_user_id: string | null; verification_pin: string; status: RideStatus }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned ride not found' });
      return;
    }
    if (pin !== ride.verification_pin) {
      res.status(400).json({ error: 'Incorrect ride verification PIN' });
      return;
    }
    try {
      transitionRideStatus({ rideId: ride.id, toStatus: 'passenger_verified', actorUserId: req.user!.id, note: 'Passenger PIN verified' });
      db.prepare(`UPDATE rides SET pin_verified_at = datetime('now') WHERE id = ?`).run(ride.id);
      res.json({ verified: true, status: 'passenger_verified' });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/rides/:id/verify-delivery-pin (Section 61 — Receiver Delivery PIN & Proof of Delivery)
  router.post('/rides/:id/verify-delivery-pin', (req, res) => {
    const pin = String(req.body?.pin || '').trim();
    const proofNote = String(req.body?.proofNote || 'Delivered and verified with receiver PIN');
    const db = getDb();
    const rideId = String(req.params.id);
    const ride = db.prepare('SELECT id, driver_user_id FROM rides WHERE id = ?').get(rideId) as
      | { id: string; driver_user_id: string | null }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned delivery ride not found' });
      return;
    }
    const parcel = db.prepare('SELECT * FROM parcel_deliveries WHERE ride_id = ?').get(rideId) as
      | { id: string; delivery_pin: string }
      | undefined;
    if (!parcel) {
      res.status(404).json({ error: 'Parcel delivery record not found for this ride' });
      return;
    }
    if (pin !== parcel.delivery_pin) {
      res.status(400).json({ error: 'Incorrect receiver delivery PIN' });
      return;
    }
    db.prepare(`UPDATE parcel_deliveries SET delivery_verified_at = datetime('now'), proof_of_delivery_note = ? WHERE id = ?`).run(
      proofNote,
      parcel.id
    );
    res.json({ deliveryVerified: true, parcel: db.prepare('SELECT * FROM parcel_deliveries WHERE id = ?').get(parcel.id) });
  });

  // POST /api/driver/rides/:id/start (Section 46, 63 & 66 — blocked without PIN verification!)
  router.post('/rides/:id/start', (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT id, driver_user_id, pin_verified_at, status FROM rides WHERE id = ?').get(req.params.id) as
      | { id: string; driver_user_id: string | null; pin_verified_at: string | null; status: RideStatus }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned ride not found' });
      return;
    }
    if (!ride.pin_verified_at || ride.status !== 'passenger_verified') {
      res.status(400).json({ error: 'Ride cannot start before passenger PIN verification' });
      return;
    }
    try {
      transitionRideStatus({ rideId: ride.id, toStatus: 'ride_in_progress', actorUserId: req.user!.id, note: 'Journey started' });
      res.json({ status: 'ride_in_progress' });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/rides/:id/complete (Section 40, 41, 46, 63)
  router.post('/rides/:id/complete', (req, res) => {
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(req.params.id) as
      | {
          id: string;
          driver_user_id: string | null;
          customer_user_id: string;
          city: string;
          category_code: string;
          estimated_fare_ngn: number;
          payment_method: string;
          status: RideStatus;
        }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned ride not found' });
      return;
    }
    try {
      const isFreeLoyalty = (ride as unknown as { is_free_loyalty_ride?: number }).is_free_loyalty_ride === 1;
      const computed = isFreeLoyalty
        ? { finalFare: 0, fareDifferenceReason: 'Novara Rewards 10-for-1 Free Ride redeemed (₦0)' }
        : calculateFinalFare({
            city: ride.city,
            categoryCode: ride.category_code,
            estimatedFare: ride.estimated_fare_ngn,
            waitingMinutes: typeof req.body?.waitingMinutes === 'number' ? req.body.waitingMinutes : 0,
            actualDistanceKm: typeof req.body?.actualDistanceKm === 'number' ? req.body.actualDistanceKm : undefined,
            actualDurationMins: typeof req.body?.actualDurationMins === 'number' ? req.body.actualDurationMins : undefined,
            estimatedDistanceKm: typeof req.body?.estimatedDistanceKm === 'number' ? req.body.estimatedDistanceKm : undefined,
            estimatedDurationMins: typeof req.body?.estimatedDurationMins === 'number' ? req.body.estimatedDurationMins : undefined
          });
      const { finalFare, fareDifferenceReason } = computed;

      transitionRideStatus({ rideId: ride.id, toStatus: 'ride_completed', actorUserId: req.user!.id, note: 'Journey completed' });
      db.prepare(`UPDATE rides SET final_fare_ngn = ?, fare_difference_reason = ?, waiting_minutes = ? WHERE id = ?`).run(
        finalFare,
        fareDifferenceReason,
        req.body?.waitingMinutes || 0,
        ride.id
      );

      // Release driver availability
      db.prepare(
        `UPDATE driver_availability SET is_available = 1, current_ride_id = NULL, idle_since = datetime('now'), updated_at = datetime('now') WHERE driver_user_id = ?`
      ).run(req.user!.id);
      db.prepare(`UPDATE driver_profiles SET completed_rides = completed_rides + 1 WHERE user_id = ?`).run(req.user!.id);

      transitionRideStatus({ rideId: ride.id, toStatus: 'payment_pending', actorUserId: req.user!.id, note: 'Awaiting payment confirmation' });

      // Settle immediately if cash confirmed OR if this is a 10-for-1 Free Loyalty Ride
      let settlement = null;
      if (isFreeLoyalty || (req.body?.confirmCashPayment && ride.payment_method === 'cash')) {
        settlement = settleRidePayment({
          rideId: ride.id,
          paymentEventId: isFreeLoyalty ? `loyalty-free-${ride.id}` : `cash-${ride.id}`,
          paymentMethod: isFreeLoyalty ? 'promo_credits' : 'cash',
          amountNgn: finalFare
        });
      }

      emitToUser(ride.customer_user_id, 'ride:completed', { rideId: ride.id, finalFare, fareDifferenceReason });
      res.json({
        ride: db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id),
        finalFare,
        fareDifferenceReason,
        settlement
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // POST /api/driver/rides/:id/cancel — Triggers recovery dispatch (Section 40, 53, 63, 66)
  router.post('/rides/:id/cancel', (req, res) => {
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      res.status(400).json({ error: 'Cancellation reason is required' });
      return;
    }
    const db = getDb();
    const ride = db.prepare('SELECT id, driver_user_id, customer_user_id, status FROM rides WHERE id = ?').get(req.params.id) as
      | { id: string; driver_user_id: string | null; customer_user_id: string; status: RideStatus }
      | undefined;
    if (!ride || ride.driver_user_id !== req.user!.id) {
      res.status(404).json({ error: 'Assigned ride not found' });
      return;
    }

    // Release driver & mark their offer declined so they aren't immediately re-offered
    db.prepare(`UPDATE driver_availability SET is_available = 1, current_ride_id = NULL, idle_since = datetime('now') WHERE driver_user_id = ?`).run(
      req.user!.id
    );
    db.prepare(`UPDATE ride_offers SET status = 'declined' WHERE ride_id = ? AND driver_user_id = ?`).run(ride.id, req.user!.id);

    // Unassign driver & trigger recovery re-dispatch!
    db.prepare(`UPDATE rides SET driver_user_id = NULL, vehicle_id = NULL, cancellation_reason = ? WHERE id = ?`).run(
      `Driver cancelled: ${reason}`,
      ride.id
    );

    try {
      transitionRideStatus({
        rideId: ride.id,
        toStatus: 'searching_for_driver',
        actorUserId: req.user!.id,
        note: `Driver cancelled (${reason}); searching for replacement driver`
      });
      const recovery = dispatchRideOffers(ride.id);
      emitToUser(ride.customer_user_id, 'ride:driver_cancelled_recovering', { rideId: ride.id, recovery });
      res.json({ cancelledByDriver: true, recovery, ride: db.prepare('SELECT * FROM rides WHERE id = ?').get(ride.id) });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // GET /api/driver/earnings (Section 51, 52 & 63)
  router.get('/earnings', (req, res) => {
    const db = getDb();
    const uid = req.user!.id;
    const balance = db.prepare('SELECT * FROM driver_balances WHERE driver_user_id = ?').get(uid);
    const ledger = db
      .prepare('SELECT * FROM financial_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
      .all(uid);
    const payouts = db.prepare('SELECT * FROM payouts WHERE recipient_user_id = ? ORDER BY requested_at DESC').all(uid);
    const ratings = db
      .prepare('SELECT * FROM ride_ratings WHERE ratee_user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(uid);
    res.json({ balance, ledger, payouts, ratings });
  });

  // POST /api/driver/payouts/request (Section 52 & 63)
  router.post('/payouts/request', (req, res) => {
    const amountNgn = Number(req.body?.amountNgn);
    if (!Number.isFinite(amountNgn) || amountNgn <= 0) {
      res.status(400).json({ error: 'Valid payout amount is required' });
      return;
    }
    try {
      const payout = requestDriverPayout({ driverUserId: req.user!.id, amountNgn });
      res.status(201).json({ payout });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Driver Intercity Manifest & QR Ticket Check-In (Mandatory Driver PWA Requirement)
  router.get('/intercity/manifests', (req, res) => {
    const db = getDb();
    const trips = db
      .prepare('SELECT * FROM intercity_trips WHERE driver_user_id = ? OR ? = \'admin\' ORDER BY departure_time ASC')
      .all(req.user!.id, req.user!.role) as Array<{ id: string }>;
    const hydrated = trips.map((t) => ({
      ...t,
      passengers: db.prepare('SELECT * FROM intercity_bookings WHERE trip_id = ? ORDER BY seat_number ASC').all(t.id)
    }));
    res.json({ manifests: hydrated });
  });

  router.post('/intercity/check-in', (req, res) => {
    const ticketCode = String(req.body?.ticketCode || '').trim().toUpperCase();
    if (!ticketCode) {
      res.status(400).json({ error: 'Ticket code is required' });
      return;
    }
    const db = getDb();
    const booking = db.prepare('SELECT * FROM intercity_bookings WHERE UPPER(ticket_code) = ?').get(ticketCode) as
      | { id: string; checked_in: number; passenger_name: string; seat_number: number }
      | undefined;
    if (!booking) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }
    if (booking.checked_in) {
      res.json({ alreadyCheckedIn: true, booking });
      return;
    }
    db.prepare(`UPDATE intercity_bookings SET checked_in = 1, checked_in_at = datetime('now') WHERE id = ?`).run(booking.id);
    res.json({ checkedIn: true, booking: db.prepare('SELECT * FROM intercity_bookings WHERE id = ?').get(booking.id) });
  });

  return router;
}
