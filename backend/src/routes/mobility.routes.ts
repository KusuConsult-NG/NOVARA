import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { allowGuestOrAuth, optionalAuth, requireAuth } from '../modules/auth/auth.js';
import { calculateFareEstimate } from '../modules/pricing/pricing.service.js';
import { dispatchRideOffers } from '../modules/dispatch/dispatch.service.js';
import { CITY_LANDMARKS } from '../lib/geo.js';
import { lookupFlightInfo } from '../modules/dispatch/queue.service.js';
import { initializeCheckout, verifyTransaction } from '../modules/payments/gateway.service.js';

export function createMobilityRouter(): Router {
  const router = Router();

  // Landmarks & geocoding helper
  router.get('/landmarks', (req, res) => {
    const city = String(req.query.city || '');
    if (city && CITY_LANDMARKS[city]) {
      res.json({ city, landmarks: CITY_LANDMARKS[city] });
      return;
    }
    res.json({ landmarks: CITY_LANDMARKS });
  });

  // =========================================================================
  // INTERCITY TRANSPORTATION & COMBINED ITINERARY (Section 59)
  // =========================================================================
  router.get('/intercity/trips', (_req, res) => {
    const db = getDb();
    const rawTrips = db.prepare('SELECT * FROM intercity_trips ORDER BY departure_time ASC').all() as Array<
      Record<string, unknown> & { id: string; total_seats: number }
    >;
    const bookedRows = db
      .prepare("SELECT trip_id, seat_number FROM intercity_bookings WHERE payment_status != 'cancelled' ORDER BY seat_number ASC")
      .all() as Array<{ trip_id: string; seat_number: number }>;

    const bookedByTrip = new Map<string, number[]>();
    for (const row of bookedRows) {
      const list = bookedByTrip.get(row.trip_id) || [];
      list.push(Number(row.seat_number));
      bookedByTrip.set(row.trip_id, list);
    }

    const trips = rawTrips.map((t) => {
      const totalSeats = Number(t.total_seats || 7);
      const bookedSeats = Array.from(new Set(bookedByTrip.get(t.id) || [])).sort((a, b) => a - b);
      const bookedSet = new Set(bookedSeats);
      const availableSeatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1).filter((n) => !bookedSet.has(n));
      return {
        ...t,
        total_seats: totalSeats,
        available_seats: availableSeatNumbers.length,
        booked_seats: bookedSeats,
        available_seat_numbers: availableSeatNumbers
      };
    });

    res.json({ trips });
  });

  router.post('/intercity/book', allowGuestOrAuth, async (req, res) => {
    const schema = z.object({
      tripId: z.string(),
      passengerName: z.string().min(2),
      passengerEmail: z.string().email().optional(),
      seatNumber: z.number().int().min(1).max(18).optional(),
      paymentMethod: z.string().default('paystack'),
      callbackUrl: z.string().url().optional(),
      includePickupRide: z
        .object({
          pickupAddress: z.string(),
          pickupLat: z.number(),
          pickupLng: z.number()
        })
        .optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid intercity booking payload' });
      return;
    }

    const db = getDb();
    const trip = db.prepare('SELECT * FROM intercity_trips WHERE id = ?').get(parsed.data.tripId) as
      | {
          id: string;
          origin_city: string;
          origin_terminal: string;
          destination_city: string;
          fare_ngn: number;
          total_seats: number;
          available_seats: number;
        }
      | undefined;
    if (!trip) {
      res.status(404).json({ error: 'Intercity trip not found' });
      return;
    }

    const totalSeats = Number(trip.total_seats || 7);
    const existingRows = db
      .prepare("SELECT seat_number FROM intercity_bookings WHERE trip_id = ? AND payment_status != 'cancelled'")
      .all(trip.id) as Array<{ seat_number: number }>;
    const bookedSet = new Set(existingRows.map((r) => Number(r.seat_number)));
    const availableSeatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1).filter((n) => !bookedSet.has(n));

    if (availableSeatNumbers.length === 0) {
      res.status(400).json({ error: 'No seats available on this trip' });
      return;
    }

    let chosenSeat: number;
    if (parsed.data.seatNumber !== undefined) {
      if (parsed.data.seatNumber < 1 || parsed.data.seatNumber > totalSeats) {
        res.status(400).json({ error: `Seat number must be between 1 and ${totalSeats}` });
        return;
      }
      if (bookedSet.has(parsed.data.seatNumber)) {
        res.status(409).json({
          error: `Seat ${parsed.data.seatNumber} is already booked. Available seats: ${availableSeatNumbers.join(', ')}`
        });
        return;
      }
      chosenSeat = parsed.data.seatNumber;
    } else {
      chosenSeat = availableSeatNumbers[0];
    }

    const itineraryId = `ITIN-${Date.now().toString(36).toUpperCase()}`;
    const bookingId = uuid();
    const ticketCode = `NVT-${Math.floor(100000 + Math.random() * 900000)}`;
    const paystackRef = `NV-IC-${bookingId.slice(0, 8).toUpperCase()}-${Date.now()}`;
    const payerEmail = parsed.data.passengerEmail || req.user!.email;

    let paystackCheckout: { authorizationUrl: string; reference: string; mode: 'live' | 'sandbox' };
    try {
      paystackCheckout = await initializeCheckout({
        email: payerEmail,
        amountNgn: trip.fare_ngn,
        reference: paystackRef,
        callbackUrl: parsed.data.callbackUrl,
        metadata: {
          intercityBookingId: bookingId,
          itineraryId,
          ticketCode,
          tripId: trip.id,
          seatNumber: chosenSeat,
          passengerName: parsed.data.passengerName
        }
      });
    } catch (err) {
      res.status(502).json({ error: `Paystack initialization error: ${(err as Error).message}` });
      return;
    }

    db.prepare(
      `INSERT INTO intercity_bookings (id, itinerary_id, trip_id, customer_user_id, passenger_name, seat_number, ticket_code, fare_ngn, payment_method, payment_status, payment_reference)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paystack', 'pending_payment', ?)`
    ).run(bookingId, itineraryId, trip.id, req.user!.id, parsed.data.passengerName, chosenSeat, ticketCode, trip.fare_ngn, paystackCheckout.reference);

    db.prepare('UPDATE intercity_trips SET available_seats = ? WHERE id = ?').run(availableSeatNumbers.length - 1, trip.id);

    // Optional linked local ride segment from home to origin terminal (Section 59)
    let pickupRide = null;
    if (parsed.data.includePickupRide) {
      const terminalLandmark =
        (CITY_LANDMARKS[trip.origin_city] || []).find((l) => l.name.includes('Terminal')) || {
          address: trip.origin_terminal,
          lat: trip.origin_city === 'Abuja' ? 9.0695 : 9.9182,
          lng: trip.origin_city === 'Abuja' ? 7.4418 : 8.8895
        };

      const stops = [
        { address: parsed.data.includePickupRide.pickupAddress, lat: parsed.data.includePickupRide.pickupLat, lng: parsed.data.includePickupRide.pickupLng },
        { address: terminalLandmark.address, lat: terminalLandmark.lat, lng: terminalLandmark.lng }
      ];
      const est = calculateFareEstimate({ customerUserId: req.user!.id, city: trip.origin_city, categoryCode: 'economy', stops });
      const reqId = uuid();
      const rideId = uuid();
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      db.prepare(
        `INSERT INTO ride_requests (id, customer_user_id, city, category_code, service_type, payment_method, fare_estimate_id, status, itinerary_id)
         VALUES (?, ?, ?, 'economy', 'ride', ?, ?, 'requested', ?)`
      ).run(reqId, req.user!.id, trip.origin_city, parsed.data.paymentMethod, est.estimateId, itineraryId);
      db.prepare(
        `INSERT INTO rides (id, ride_request_id, reference_code, customer_user_id, city, category_code, service_type, status, verification_pin, payment_method, estimated_fare_ngn, metadata_json)
         VALUES (?, ?, ?, ?, ?, 'economy', 'ride', 'requested', ?, ?, ?, ?)`
      ).run(rideId, reqId, `NVR-ITIN-${Math.floor(1000 + Math.random() * 9000)}`, req.user!.id, trip.origin_city, pin, parsed.data.paymentMethod, est.totalEstimated, JSON.stringify({ itineraryId, linkedIntercityBookingId: bookingId }));
      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 0, \'pickup\', ?, ?, ?)').run(uuid(), rideId, stops[0].address, stops[0].lat, stops[0].lng);
      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 1, \'destination\', ?, ?, ?)').run(uuid(), rideId, stops[1].address, stops[1].lat, stops[1].lng);
      dispatchRideOffers(rideId);
      pickupRide = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId);
    }

    const booking = db.prepare('SELECT * FROM intercity_bookings WHERE id = ?').get(bookingId);
    res.status(201).json({
      itineraryId,
      booking,
      pickupRide,
      paystack: {
        authorizationUrl: paystackCheckout.authorizationUrl,
        reference: paystackCheckout.reference,
        mode: paystackCheckout.mode,
        amountNgn: trip.fare_ngn,
        email: payerEmail
      },
      ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
    });
  });

  router.post('/intercity/verify-payment', optionalAuth, async (req, res) => {
    const reference = String(req.body?.reference || '').trim();
    if (!reference) {
      res.status(400).json({ error: 'Paystack payment reference is required' });
      return;
    }
    const db = getDb();
    const booking = db
      .prepare(
        `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type
         FROM intercity_bookings b
         JOIN intercity_trips t ON t.id = b.trip_id
         WHERE b.payment_reference = ?`
      )
      .get(reference) as (Record<string, unknown> & { id: string; payment_status: string }) | undefined;
    if (!booking) {
      res.status(404).json({ error: 'No intercity booking found for that Paystack reference' });
      return;
    }
    try {
      const verification = await verifyTransaction(reference);
      db.prepare("UPDATE intercity_bookings SET payment_status = 'paid' WHERE id = ?").run(booking.id);
      const updated = db
        .prepare(
          `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type
           FROM intercity_bookings b
           JOIN intercity_trips t ON t.id = b.trip_id
           WHERE b.id = ?`
        )
        .get(booking.id);
      res.json({ verified: true, mode: verification.mode, channel: verification.channel, booking: updated });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.get('/intercity/my-bookings', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({ bookings: [] });
      return;
    }
    const bookings = getDb()
      .prepare(
        `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type
         FROM intercity_bookings b
         JOIN intercity_trips t ON t.id = b.trip_id
         WHERE b.customer_user_id = ?
         ORDER BY b.created_at DESC`
      )
      .all(req.user!.id);
    res.json({ bookings });
  });

  // =========================================================================
  // ON-DEMAND PARCEL DELIVERY (Section 61 — shares dispatch engine)
  // =========================================================================
  router.post('/delivery/request', allowGuestOrAuth, (req, res) => {
    const schema = z.object({
      city: z.string().default('Jos'),
      pickupAddress: z.string().min(2),
      pickupLat: z.number(),
      pickupLng: z.number(),
      deliveryAddress: z.string().min(2),
      deliveryLat: z.number(),
      deliveryLng: z.number(),
      senderName: z.string().min(2),
      senderPhone: z.string().min(7),
      receiverName: z.string().min(2),
      receiverPhone: z.string().min(7),
      parcelDescription: z.string().min(2),
      sizeCategory: z.enum(['small', 'medium', 'large']).default('small'),
      weightKg: z.number().positive().default(2),
      specialInstructions: z.string().optional(),
      paymentMethod: z.enum(['cash', 'debit_card', 'bank_transfer', 'wallet', 'corporate', 'promo_credits']).default('debit_card')
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid delivery request', details: parsed.error.flatten() });
      return;
    }
    try {
      const d = parsed.data;
      const stops = [
        { address: d.pickupAddress, lat: d.pickupLat, lng: d.pickupLng },
        { address: d.deliveryAddress, lat: d.deliveryLat, lng: d.deliveryLng }
      ];
      const estimate = calculateFareEstimate({ customerUserId: req.user!.id, city: d.city, categoryCode: 'delivery', stops });
      const sizeSurcharge = d.sizeCategory === 'large' ? 800 : d.sizeCategory === 'medium' ? 400 : 0;
      const totalEstimated = estimate.totalEstimated + sizeSurcharge;

      const db = getDb();
      const requestId = uuid();
      const rideId = uuid();
      const pickupPin = String(Math.floor(1000 + Math.random() * 9000));
      const deliveryPin = String(Math.floor(1000 + Math.random() * 9000));

      db.prepare(
        `INSERT INTO ride_requests (id, customer_user_id, city, category_code, service_type, payment_method, fare_estimate_id, status)
         VALUES (?, ?, ?, 'delivery', 'delivery', ?, ?, 'requested')`
      ).run(requestId, req.user!.id, d.city, d.paymentMethod, estimate.estimateId);

      db.prepare(
        `INSERT INTO rides (id, ride_request_id, reference_code, customer_user_id, city, category_code, service_type, status, verification_pin, payment_method, estimated_fare_ngn)
         VALUES (?, ?, ?, ?, ?, 'delivery', 'delivery', 'requested', ?, ?, ?)`
      ).run(rideId, requestId, `NVD-${Date.now().toString(36).toUpperCase()}`, req.user!.id, d.city, pickupPin, d.paymentMethod, totalEstimated);

      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 0, \'pickup\', ?, ?, ?)').run(uuid(), rideId, d.pickupAddress, d.pickupLat, d.pickupLng);
      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 1, \'destination\', ?, ?, ?)').run(uuid(), rideId, d.deliveryAddress, d.deliveryLat, d.deliveryLng);

      const parcelId = uuid();
      db.prepare(
        `INSERT INTO parcel_deliveries (id, ride_id, sender_name, sender_phone, receiver_name, receiver_phone, parcel_description, size_category, weight_kg, special_instructions, delivery_pin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(parcelId, rideId, d.senderName, d.senderPhone, d.receiverName, d.receiverPhone, d.parcelDescription, d.sizeCategory, d.weightKg, d.specialInstructions || null, deliveryPin);

      const dispatch = dispatchRideOffers(rideId);
      res.status(201).json({
        ride: db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId),
        parcel: db.prepare('SELECT * FROM parcel_deliveries WHERE id = ?').get(parcelId),
        estimate: { ...estimate, sizeSurcharge, totalEstimated },
        dispatch,
        ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // =========================================================================
  // PRIVATE CHARTER REQUESTS
  // =========================================================================
  router.post('/charter/request', allowGuestOrAuth, (req, res) => {
    const schema = z.object({
      city: z.string().default('Jos'),
      vehicleType: z.string().min(2),
      pickupAddress: z.string().min(2),
      destinationAddress: z.string().min(2),
      tripDate: z.string().min(8),
      durationHours: z.number().int().min(1).default(4),
      passengers: z.number().int().min(1).default(4),
      notes: z.string().optional()
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid charter request' });
      return;
    }
    const db = getDb();
    const id = uuid();
    const d = parsed.data;
    db.prepare(
      `INSERT INTO charter_requests (id, customer_user_id, city, vehicle_type, pickup_address, destination_address, trip_date, duration_hours, passengers, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested')`
    ).run(id, req.user!.id, d.city, d.vehicleType, d.pickupAddress, d.destinationAddress, d.tripDate, d.durationHours, d.passengers, d.notes || null);
    res.status(201).json({
      charter: db.prepare('SELECT * FROM charter_requests WHERE id = ?').get(id),
      ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
    });
  });

  router.get('/charter/my-requests', optionalAuth, (req, res) => {
    if (!req.user) {
      res.json({ charters: [] });
      return;
    }
    res.json({
      charters: getDb().prepare('SELECT * FROM charter_requests WHERE customer_user_id = ? ORDER BY created_at DESC').all(req.user!.id)
    });
  });

  // Web Push subscription registration (Customer & Driver PWAs)
  router.post('/push/subscribe', requireAuth, (req, res) => {
    const { appId = 'customer-pwa', endpoint, keys } = req.body || {};
    if (!endpoint) {
      res.status(400).json({ error: 'Push endpoint required' });
      return;
    }
    getDb()
      .prepare(
        `INSERT INTO push_subscriptions (id, user_id, app_id, endpoint, keys_json)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, keys_json = excluded.keys_json`
      )
      .run(uuid(), req.user!.id, appId, endpoint, JSON.stringify(keys || {}));
    res.status(201).json({ subscribed: true });
  });

  router.get('/push/vapid-key', (_req, res) => {
    res.json({
      publicKey: process.env.VAPID_PUBLIC_KEY || null,
      configured: Boolean(process.env.VAPID_PUBLIC_KEY)
    });
  });

  router.get('/flights/:flightNumber', (req, res) => {
    res.json({ flight: lookupFlightInfo(String(req.params.flightNumber)) });
  });

  return router;
}
