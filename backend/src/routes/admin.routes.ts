import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { getDb } from '../db/database.js';
import { requireAuth, requireRole } from '../modules/auth/auth.js';
import { manualAssignDriver, sweepStaleDrivers, transitionRideStatus } from '../modules/dispatch/dispatch.service.js';
import { processPayoutAction } from '../modules/payments/ledger.service.js';

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireRole('admin', 'terminal_ops'));

  // Dashboard summary metrics (Section 57)
  router.get('/metrics', (_req, res) => {
    const db = getDb();
    const activeRides = (db.prepare(`SELECT COUNT(*) as c FROM rides WHERE status IN ('driver_assigned','driver_approaching','driver_arrived','waiting_for_passenger','passenger_verified','ride_in_progress')`).get() as { c: number }).c;
    const pendingRequests = (db.prepare(`SELECT COUNT(*) as c FROM rides WHERE status IN ('requested','searching_for_driver')`).get() as { c: number }).c;
    const onlineDrivers = (db.prepare(`SELECT COUNT(*) as c FROM driver_availability WHERE is_online = 1`).get() as { c: number }).c;
    const offlineDrivers = (db.prepare(`SELECT COUNT(*) as c FROM driver_availability WHERE is_online = 0`).get() as { c: number }).c;
    const availableVehicles = (db.prepare(`SELECT COUNT(*) as c FROM vehicles WHERE status = 'approved'`).get() as { c: number }).c;
    const completedRides = (db.prepare(`SELECT COUNT(*) as c FROM rides WHERE status IN ('ride_completed','payment_pending','paid')`).get() as { c: number }).c;
    const cancelledRides = (db.prepare(`SELECT COUNT(*) as c FROM rides WHERE status = 'cancelled'`).get() as { c: number }).c;
    const financials = db.prepare(`SELECT COALESCE(SUM(final_fare_ngn),0) as revenue, COALESCE(SUM(platform_commission_ngn),0) as commissions, COALESCE(SUM(driver_earnings_ngn),0) as driver_earnings FROM rides WHERE payment_status = 'paid'`).get();
    const pendingPayouts = (db.prepare(`SELECT COUNT(*) as c FROM payouts WHERE status = 'pending'`).get() as { c: number }).c;
    const openIncidents = (db.prepare(`SELECT COUNT(*) as c FROM ride_incidents WHERE status != 'resolved'`).get() as { c: number }).c;
    const driverApplications = (db.prepare(`SELECT COUNT(*) as c FROM driver_profiles WHERE onboarding_status IN ('application_submitted','under_review','additional_info_required')`).get() as { c: number }).c;

    const totalOffers = (db.prepare('SELECT COUNT(*) as c FROM ride_offers').get() as { c: number }).c;
    const acceptedOffers = (db.prepare(`SELECT COUNT(*) as c FROM ride_offers WHERE status = 'accepted'`).get() as { c: number }).c;
    const acceptanceRatePct = totalOffers > 0 ? Math.round((acceptedOffers / totalOffers) * 100) : 100;

    res.json({
      activeRides,
      pendingRequests,
      onlineDrivers,
      offlineDrivers,
      availableVehicles,
      completedRides,
      cancelledRides,
      financials,
      pendingPayouts,
      openIncidents,
      driverApplications,
      acceptanceRatePct
    });
  });

  // Live operations map feed (Section 57)
  router.get('/live-map', (_req, res) => {
    const db = getDb();
    sweepStaleDrivers();
    const drivers = db
      .prepare(
        `SELECT u.id, u.full_name, dp.onboarding_status, da.is_online, da.is_available, da.city, da.last_lat, da.last_lng, da.last_location_at, da.location_stale, da.current_ride_id, v.plate_number, v.make, v.model
         FROM driver_availability da
         JOIN users u ON u.id = da.driver_user_id
         JOIN driver_profiles dp ON dp.user_id = u.id
         LEFT JOIN vehicles v ON v.driver_user_id = u.id`
      )
      .all();
    const rides = db
      .prepare(
        `SELECT r.*,
                (SELECT address FROM ride_stops WHERE ride_id = r.id AND stop_type = 'pickup' LIMIT 1) as pickup_address,
                (SELECT lat FROM ride_stops WHERE ride_id = r.id AND stop_type = 'pickup' LIMIT 1) as pickup_lat,
                (SELECT lng FROM ride_stops WHERE ride_id = r.id AND stop_type = 'pickup' LIMIT 1) as pickup_lng,
                (SELECT address FROM ride_stops WHERE ride_id = r.id AND stop_type = 'destination' LIMIT 1) as destination_address
         FROM rides r
         WHERE r.status NOT IN ('paid','cancelled')
         ORDER BY r.created_at DESC LIMIT 50`
      )
      .all();
    res.json({ drivers, rides });
  });

  // Rides management & manual dispatch
  router.get('/rides', (_req, res) => {
    const db = getDb();
    const rides = db
      .prepare(
        `SELECT r.*, cu.full_name as customer_name, du.full_name as driver_name
         FROM rides r
         JOIN users cu ON cu.id = r.customer_user_id
         LEFT JOIN users du ON du.id = r.driver_user_id
         ORDER BY r.created_at DESC LIMIT 100`
      )
      .all();
    res.json({ rides });
  });

  router.post('/rides/:id/assign', requireRole('admin'), (req, res) => {
    const driverUserId = String(req.body?.driverUserId || '');
    if (!driverUserId) {
      res.status(400).json({ error: 'driverUserId is required' });
      return;
    }
    try {
      const ride = manualAssignDriver(String(req.params.id), driverUserId, req.user!.id);
      res.json({ ride });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/rides/:id/cancel', requireRole('admin'), (req, res) => {
    const reason = String(req.body?.reason || 'Cancelled by operations');
    const rideId = String(req.params.id);
    try {
      transitionRideStatus({ rideId, toStatus: 'cancelled', actorUserId: req.user!.id, note: reason });
      const db = getDb();
      const ride = db.prepare('SELECT driver_user_id FROM rides WHERE id = ?').get(rideId) as { driver_user_id: string | null } | undefined;
      if (ride?.driver_user_id) {
        db.prepare(`UPDATE driver_availability SET is_available = 1, current_ride_id = NULL WHERE driver_user_id = ?`).run(ride.driver_user_id);
      }
      res.json({ cancelled: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Operating Models (Section 37)
  router.get('/operating-models', (_req, res) => {
    res.json({ models: getDb().prepare('SELECT * FROM operating_models').all() });
  });

  router.patch('/operating-models/:code', requireRole('admin'), (req, res) => {
    const enabled = req.body?.enabled ? 1 : 0;
    const code = String(req.params.code);
    getDb().prepare(`UPDATE operating_models SET enabled = ?, updated_at = datetime('now') WHERE code = ?`).run(enabled, code);
    res.json({ model: getDb().prepare('SELECT * FROM operating_models WHERE code = ?').get(code) });
  });

  // Driver Applications & Approvals (Section 44 & 57)
  router.get('/driver-applications', (_req, res) => {
    const db = getDb();
    const drivers = db
      .prepare(
        `SELECT u.id, u.full_name, u.email, u.phone, u.status as user_status, dp.*, v.id as vehicle_id, v.plate_number, v.make, v.model, v.status as vehicle_status
         FROM users u
         JOIN driver_profiles dp ON dp.user_id = u.id
         LEFT JOIN vehicles v ON v.driver_user_id = u.id
         ORDER BY dp.created_at DESC`
      )
      .all();
    res.json({ drivers });
  });

  router.patch('/driver-applications/:driverId', requireRole('admin'), (req, res) => {
    const status = String(req.body?.status || '');
    const allowed = ['application_submitted', 'under_review', 'additional_info_required', 'approved', 'rejected', 'suspended', 'inactive'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid onboarding status' });
      return;
    }
    const db = getDb();
    const driverId = String(req.params.driverId);
    db.prepare(`UPDATE driver_profiles SET onboarding_status = ?, updated_at = datetime('now') WHERE user_id = ?`).run(status, driverId);
    if (status === 'approved') {
      db.prepare(`UPDATE vehicles SET status = 'approved' WHERE driver_user_id = ?`).run(driverId);
      db.prepare(`UPDATE driver_documents SET verification_status = 'verified', reviewed_by = ? WHERE driver_user_id = ?`).run(
        req.user!.id,
        driverId
      );
    }
    if (status === 'suspended') {
      db.prepare(`UPDATE driver_availability SET is_online = 0, is_available = 0 WHERE driver_user_id = ?`).run(driverId);
    }
    res.json({ driver: db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(driverId) });
  });

  // Ride Categories CRUD (Section 38)
  router.get('/ride-categories', (_req, res) => {
    res.json({ categories: getDb().prepare('SELECT * FROM ride_categories ORDER BY sort_order ASC').all() });
  });

  router.post('/ride-categories', requireRole('admin'), (req, res) => {
    const { code, name, description, capacity = 4 } = req.body || {};
    if (!code || !name) {
      res.status(400).json({ error: 'code and name required' });
      return;
    }
    const id = uuid();
    getDb()
      .prepare('INSERT INTO ride_categories (id, code, name, description, capacity, active, sort_order) VALUES (?, ?, ?, ?, ?, 1, 99)')
      .run(id, String(code).toLowerCase(), String(name), String(description || ''), Number(capacity));
    res.status(201).json({ category: getDb().prepare('SELECT * FROM ride_categories WHERE id = ?').get(id) });
  });

  router.patch('/ride-categories/:id', requireRole('admin'), (req, res) => {
    const { name, description, active } = req.body || {};
    const catId = String(req.params.id);
    getDb()
      .prepare(
        `UPDATE ride_categories SET name = COALESCE(?, name), description = COALESCE(?, description), active = COALESCE(?, active) WHERE id = ?`
      )
      .run(name ?? null, description ?? null, active === undefined ? null : active ? 1 : 0, catId);
    res.json({ category: getDb().prepare('SELECT * FROM ride_categories WHERE id = ?').get(catId) });
  });

  // Pricing Rules CRUD (Section 41 & 42)
  router.get('/ride-pricing', (_req, res) => {
    res.json({ rules: getDb().prepare('SELECT * FROM ride_pricing_rules ORDER BY city ASC, category_code ASC').all() });
  });

  router.patch('/ride-pricing/:id', requireRole('admin'), (req, res) => {
    const b = req.body || {};
    getDb()
      .prepare(
        `UPDATE ride_pricing_rules SET
          base_fare_ngn = COALESCE(?, base_fare_ngn),
          per_km_ngn = COALESCE(?, per_km_ngn),
          per_min_ngn = COALESCE(?, per_min_ngn),
          minimum_fare_ngn = COALESCE(?, minimum_fare_ngn),
          booking_fee_ngn = COALESCE(?, booking_fee_ngn),
          airport_surcharge_ngn = COALESCE(?, airport_surcharge_ngn),
          cancellation_fee_ngn = COALESCE(?, cancellation_fee_ngn),
          dynamic_pricing_enabled = COALESCE(?, dynamic_pricing_enabled),
          dynamic_min_multiplier = COALESCE(?, dynamic_min_multiplier),
          dynamic_max_multiplier = COALESCE(?, dynamic_max_multiplier),
          updated_at = datetime('now')
         WHERE id = ?`
      )
      .run(
        b.base_fare_ngn ?? null,
        b.per_km_ngn ?? null,
        b.per_min_ngn ?? null,
        b.minimum_fare_ngn ?? null,
        b.booking_fee_ngn ?? null,
        b.airport_surcharge_ngn ?? null,
        b.cancellation_fee_ngn ?? null,
        b.dynamic_pricing_enabled === undefined ? null : b.dynamic_pricing_enabled ? 1 : 0,
        b.dynamic_min_multiplier ?? null,
        b.dynamic_max_multiplier ?? null,
        String(req.params.id)
      );
    res.json({ rule: getDb().prepare('SELECT * FROM ride_pricing_rules WHERE id = ?').get(String(req.params.id)) });
  });

  // Service Zones / Geofences (Section 58)
  router.get('/service-zones', (_req, res) => {
    res.json({ zones: getDb().prepare('SELECT * FROM geofences ORDER BY city ASC, zone_type ASC').all() });
  });

  router.post('/service-zones', requireRole('admin'), (req, res) => {
    const { city, name, zoneType, polygon, pickupAllowed = true, destinationAllowed = true, airportSurchargeNgn = 0, maxSearchRadiusKm = 12 } = req.body || {};
    if (!city || !name || !Array.isArray(polygon)) {
      res.status(400).json({ error: 'city, name, and polygon array required' });
      return;
    }
    const id = uuid();
    getDb()
      .prepare(
        `INSERT INTO geofences (id, city, name, zone_type, polygon_json, pickup_allowed, destination_allowed, airport_surcharge_ngn, max_search_radius_km, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(id, city, name, zoneType || 'service_zone', JSON.stringify(polygon), pickupAllowed ? 1 : 0, destinationAllowed ? 1 : 0, airportSurchargeNgn, maxSearchRadiusKm);
    res.status(201).json({ zone: getDb().prepare('SELECT * FROM geofences WHERE id = ?').get(id) });
  });

  // Commission Rules (Section 51)
  router.get('/commissions', (_req, res) => {
    res.json({ rules: getDb().prepare('SELECT * FROM commission_rules ORDER BY priority ASC').all() });
  });

  router.post('/commissions', requireRole('admin'), (req, res) => {
    const { name, commissionType = 'percentage', rateValue, city = null, categoryCode = null, fleetSharePct = 0, priority = 10 } = req.body || {};
    if (!name || rateValue === undefined) {
      res.status(400).json({ error: 'name and rateValue required' });
      return;
    }
    const id = uuid();
    getDb()
      .prepare(
        `INSERT INTO commission_rules (id, name, commission_type, rate_value, city, category_code, fleet_share_pct, priority, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(id, name, commissionType, Number(rateValue), city, categoryCode, Number(fleetSharePct), Number(priority));
    res.status(201).json({ rule: getDb().prepare('SELECT * FROM commission_rules WHERE id = ?').get(id) });
  });

  // Payouts & Reconciliation (Section 52 & 66)
  router.get('/payouts', (_req, res) => {
    const payouts = getDb()
      .prepare(
        `SELECT p.*, u.full_name as recipient_name, u.email as recipient_email
         FROM payouts p JOIN users u ON u.id = p.recipient_user_id
         ORDER BY p.requested_at DESC`
      )
      .all();
    res.json({ payouts });
  });

  router.post('/payouts/:id/action', requireRole('admin'), (req, res) => {
    const action = req.body?.action as 'approve_and_pay' | 'fail' | 'reconcile';
    try {
      const payout = processPayoutAction({ payoutId: String(req.params.id), action, failureReason: req.body?.failureReason });
      res.json({ payout });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Fleet Partners (Section 56)
  router.get('/fleet-partners', (_req, res) => {
    const partners = getDb()
      .prepare(
        `SELECT fp.*, u.full_name as owner_name, u.email as owner_email
         FROM fleet_partners fp JOIN users u ON u.id = fp.owner_user_id
         ORDER BY fp.created_at DESC`
      )
      .all();
    res.json({ partners });
  });

  router.patch('/fleet-partners/:id', requireRole('admin'), (req, res) => {
    const status = String(req.body?.status || 'approved');
    const fpId = String(req.params.id);
    getDb().prepare('UPDATE fleet_partners SET status = ? WHERE id = ?').run(status, fpId);
    res.json({ partner: getDb().prepare('SELECT * FROM fleet_partners WHERE id = ?').get(fpId) });
  });

  // Incidents (Section 54 & 57)
  router.get('/incidents', (_req, res) => {
    const incidents = getDb()
      .prepare(
        `SELECT i.*, u.full_name as reporter_name, r.reference_code
         FROM ride_incidents i
         JOIN users u ON u.id = i.reporter_user_id
         LEFT JOIN rides r ON r.id = i.ride_id
         ORDER BY i.created_at DESC`
      )
      .all();
    res.json({ incidents });
  });

  router.patch('/incidents/:id', requireRole('admin'), (req, res) => {
    const { status = 'resolved', resolutionNotes = '' } = req.body || {};
    const incId = String(req.params.id);
    getDb().prepare('UPDATE ride_incidents SET status = ?, resolution_notes = ? WHERE id = ?').run(status, resolutionNotes, incId);
    res.json({ incident: getDb().prepare('SELECT * FROM ride_incidents WHERE id = ?').get(incId) });
  });

  // Refund Processing (Section 57 — Idempotent refund ledger entry)
  router.post('/rides/:id/refund', requireRole('admin'), (req, res) => {
    const rideId = String(req.params.id);
    const reason = String(req.body?.reason || 'Admin approved refund');
    const db = getDb();
    const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId) as
      | { id: string; customer_user_id: string; final_fare_ngn: number | null; estimated_fare_ngn: number; payment_status: string }
      | undefined;
    if (!ride) {
      res.status(404).json({ error: 'Ride not found' });
      return;
    }
    if (ride.payment_status === 'refunded') {
      res.json({ alreadyRefunded: true, ride });
      return;
    }
    const amountNgn = Number(req.body?.amountNgn || ride.final_fare_ngn || ride.estimated_fare_ngn);
    db.prepare(
      `INSERT OR IGNORE INTO financial_ledger (id, idempotency_key, ride_id, user_id, entry_type, amount_ngn, direction, description)
       VALUES (?, ?, ?, ?, 'refund', ?, 'credit', ?)`
    ).run(uuid(), `ride:${rideId}:refund`, rideId, ride.customer_user_id, amountNgn, reason);
    db.prepare(`UPDATE rides SET payment_status = 'refunded', updated_at = datetime('now') WHERE id = ?`).run(rideId);
    res.json({ refunded: true, amountNgn, ride: db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId) });
  });

  // Create Pricing Rule (Section 41 & 57)
  router.post('/ride-pricing', requireRole('admin'), (req, res) => {
    const b = req.body || {};
    if (!b.city || !b.category_code) {
      res.status(400).json({ error: 'city and category_code are required' });
      return;
    }
    const id = uuid();
    getDb()
      .prepare(
        `INSERT INTO ride_pricing_rules (id, city, category_code, base_fare_ngn, per_km_ngn, per_min_ngn, minimum_fare_ngn, booking_fee_ngn, airport_surcharge_ngn, cancellation_fee_ngn, dynamic_pricing_enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        String(b.city),
        String(b.category_code),
        Number(b.base_fare_ngn || 600),
        Number(b.per_km_ngn || 180),
        Number(b.per_min_ngn || 30),
        Number(b.minimum_fare_ngn || 1200),
        Number(b.booking_fee_ngn || 100),
        Number(b.airport_surcharge_ngn || 0),
        Number(b.cancellation_fee_ngn || 500),
        b.dynamic_pricing_enabled ? 1 : 0
      );
    res.status(201).json({ rule: getDb().prepare('SELECT * FROM ride_pricing_rules WHERE id = ?').get(id) });
  });

  // Operational CSV Report Export (Section 57)
  router.get('/reports/csv', (_req, res) => {
    const rows = getDb()
      .prepare(
        `SELECT r.reference_code, r.city, r.category_code, r.status, r.payment_method, r.payment_status,
                r.estimated_fare_ngn, COALESCE(r.final_fare_ngn, 0) as final_fare_ngn,
                COALESCE(r.platform_commission_ngn, 0) as commission_ngn,
                COALESCE(r.driver_earnings_ngn, 0) as driver_earnings_ngn, r.created_at
         FROM rides r ORDER BY r.created_at DESC LIMIT 500`
      )
      .all() as Array<Record<string, unknown>>;
    const header = 'reference_code,city,category,status,payment_method,payment_status,estimated_fare_ngn,final_fare_ngn,commission_ngn,driver_earnings_ngn,created_at';
    const lines = rows.map((r) =>
      [r.reference_code, r.city, r.category_code, r.status, r.payment_method, r.payment_status, r.estimated_fare_ngn, r.final_fare_ngn, r.commission_ngn, r.driver_earnings_ngn, r.created_at].join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="novara-operations-report.csv"');
    res.send([header, ...lines].join('\n'));
  });

  return router;
}

export function createFleetRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireRole('fleet_partner', 'admin'));

  router.get('/overview', (req, res) => {
    const db = getDb();
    const partner =
      req.user!.role === 'admin'
        ? (db.prepare('SELECT * FROM fleet_partners LIMIT 1').get() as { id: string } | undefined)
        : (db.prepare('SELECT * FROM fleet_partners WHERE owner_user_id = ?').get(req.user!.id) as { id: string } | undefined);

    if (!partner) {
      res.json({ partner: null, vehicles: [], drivers: [], rides: [], earnings: { totalFleetEarnings: 0, totalGross: 0 } });
      return;
    }

    const vehicles = db.prepare('SELECT * FROM vehicles WHERE fleet_partner_id = ?').all(partner.id);
    const drivers = db
      .prepare(
        `SELECT u.id, u.full_name, u.phone, dp.onboarding_status, dp.rating_avg, dp.completed_rides, da.is_online, da.is_available
         FROM driver_profiles dp
         JOIN users u ON u.id = dp.user_id
         LEFT JOIN driver_availability da ON da.driver_user_id = u.id
         WHERE dp.fleet_partner_id = ?`
      )
      .all(partner.id);
    const rides = db.prepare('SELECT * FROM rides WHERE fleet_partner_id = ? ORDER BY created_at DESC LIMIT 50').all(partner.id);
    const earnings = db
      .prepare(
        `SELECT COALESCE(SUM(fleet_earnings_ngn),0) as totalFleetEarnings, COALESCE(SUM(final_fare_ngn),0) as totalGross, COUNT(*) as completedCount
         FROM rides WHERE fleet_partner_id = ? AND payment_status = 'paid'`
      )
      .get(partner.id);

    res.json({ partner, vehicles, drivers, rides, earnings });
  });

  router.post('/vehicles', (req, res) => {
    const db = getDb();
    const partner = db.prepare('SELECT id FROM fleet_partners WHERE owner_user_id = ?').get(req.user!.id) as { id: string } | undefined;
    if (!partner) {
      res.status(404).json({ error: 'Fleet partner profile not found' });
      return;
    }
    const { plateNumber, make, model, year = 2020, color = 'Silver', seats = 4, categoryCodes = ['economy'] } = req.body || {};
    const id = uuid();
    db.prepare(
      `INSERT INTO vehicles (id, fleet_partner_id, operating_model, plate_number, make, model, year, color, seats, category_codes, status)
       VALUES (?, ?, 'third_party_fleet', ?, ?, ?, ?, ?, ?, ?, 'pending_approval')`
    ).run(id, partner.id, plateNumber, make, model, Number(year), color, Number(seats), JSON.stringify(categoryCodes));
    res.status(201).json({ vehicle: db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) });
  });

  // Assign a driver to a fleet vehicle (Section 56)
  router.post('/assign-driver', (req, res) => {
    const { vehicleId, driverUserId } = req.body || {};
    if (!vehicleId || !driverUserId) {
      res.status(400).json({ error: 'vehicleId and driverUserId are required' });
      return;
    }
    const db = getDb();
    db.prepare('UPDATE vehicles SET driver_user_id = ? WHERE id = ?').run(String(driverUserId), String(vehicleId));
    res.json({ assigned: true, vehicle: db.prepare('SELECT * FROM vehicles WHERE id = ?').get(String(vehicleId)) });
  });

  // Fleet Commission Statement CSV Export (Section 56)
  router.get('/statement.csv', (req, res) => {
    const db = getDb();
    const partner =
      req.user!.role === 'admin'
        ? (db.prepare('SELECT id FROM fleet_partners LIMIT 1').get() as { id: string } | undefined)
        : (db.prepare('SELECT id FROM fleet_partners WHERE owner_user_id = ?').get(req.user!.id) as { id: string } | undefined);
    const rows = partner
      ? (db.prepare('SELECT reference_code, city, category_code, final_fare_ngn, platform_commission_ngn, fleet_earnings_ngn, driver_earnings_ngn, created_at FROM rides WHERE fleet_partner_id = ? ORDER BY created_at DESC').all(partner.id) as Array<Record<string, unknown>>)
      : [];
    const header = 'reference_code,city,category,final_fare_ngn,platform_commission_ngn,fleet_earnings_ngn,driver_earnings_ngn,created_at';
    const lines = rows.map((r) => [r.reference_code, r.city, r.category_code, r.final_fare_ngn, r.platform_commission_ngn, r.fleet_earnings_ngn, r.driver_earnings_ngn, r.created_at].join(','));
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="novara-fleet-statement.csv"');
    res.send([header, ...lines].join('\n'));
  });

  return router;
}

export function createTerminalRouter(): Router {
  const router = Router();
  router.use(requireAuth, requireRole('terminal_ops', 'admin', 'driver'));

  router.get('/departures', (_req, res) => {
    const db = getDb();
    const trips = db.prepare('SELECT * FROM intercity_trips ORDER BY departure_time ASC').all() as Array<{ id: string }>;
    const departures = trips.map((t) => ({
      ...t,
      passengers: db.prepare('SELECT * FROM intercity_bookings WHERE trip_id = ? ORDER BY seat_number ASC').all(t.id)
    }));
    res.json({ departures });
  });

  router.patch('/trips/:id/status', requireRole('terminal_ops', 'admin'), (req, res) => {
    const status = String(req.body?.status || '');
    if (!['scheduled', 'boarding', 'departed', 'arrived', 'cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid trip status' });
      return;
    }
    const id = String(req.params.id);
    getDb().prepare('UPDATE intercity_trips SET status = ? WHERE id = ?').run(status, id);
    res.json({ trip: getDb().prepare('SELECT * FROM intercity_trips WHERE id = ?').get(id) });
  });

  return router;
}
