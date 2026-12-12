import { Router } from 'express';
import { v4 as uuid } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/database.js';
import { allowGuestOrAuth, optionalAuth, requireAuth } from '../modules/auth/auth.js';
import { calculateFareEstimate } from '../modules/pricing/pricing.service.js';
import { dispatchRideOffers } from '../modules/dispatch/dispatch.service.js';
import { CITY_LANDMARKS, haversineKm } from '../lib/geo.js';
import { lookupFlightInfo } from '../modules/dispatch/queue.service.js';
import { initializeCheckout, verifyTransaction } from '../modules/payments/gateway.service.js';
import { TERMINAL_COORDS, resolvePostalCode, matchStreetToPostal } from '../modules/mobility/postalCodes.js';


/** Compare Nigerian phone numbers by their last 10 digits (handles 0803…, +234 803…, 234803…). */
function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  const norm = (v: string | null | undefined) => String(v || '').replace(/\D/g, '').slice(-10);
  const na = norm(a);
  const nb = norm(b);
  return na.length === 10 && na === nb;
}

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
    const rawTrips = db
      .prepare(
        `SELECT t.*,
                u.full_name AS driver_name,
                u.phone AS driver_phone,
                COALESCE(dp.rating_avg, 4.9) AS driver_rating,
                COALESCE(t.plate_number, v.plate_number) AS vehicle_plate,
                v.color AS vehicle_color
         FROM intercity_trips t
         LEFT JOIN users u ON u.id = t.driver_user_id
         LEFT JOIN driver_profiles dp ON dp.user_id = t.driver_user_id
         LEFT JOIN vehicles v ON v.driver_user_id = t.driver_user_id
         WHERE t.status != 'retired'
         ORDER BY t.departure_time ASC`
      )
      .all() as Array<Record<string, unknown> & { id: string; total_seats: number }>;

    const bookedRows = db
      .prepare(
        "SELECT trip_id, seat_number, passenger_gender FROM intercity_bookings WHERE payment_status != 'cancelled' ORDER BY seat_number ASC"
      )
      .all() as Array<{ trip_id: string; seat_number: number; passenger_gender?: string | null }>;

    const bookedByTrip = new Map<string, number[]>();
    const femaleSeatsByTrip = new Map<string, number[]>();
    for (const row of bookedRows) {
      const list = bookedByTrip.get(row.trip_id) || [];
      list.push(Number(row.seat_number));
      bookedByTrip.set(row.trip_id, list);
      if (String(row.passenger_gender || '').toLowerCase() === 'female') {
        const fList = femaleSeatsByTrip.get(row.trip_id) || [];
        fList.push(Number(row.seat_number));
        femaleSeatsByTrip.set(row.trip_id, fList);
      }
    }

    const trips = rawTrips.map((t) => {
      const totalSeats = Number(t.total_seats || 5);
      const bookedSeats = Array.from(new Set(bookedByTrip.get(t.id) || [])).sort((a, b) => a - b);
      const femaleSeats = Array.from(new Set(femaleSeatsByTrip.get(t.id) || [])).sort((a, b) => a - b);
      const bookedSet = new Set(bookedSeats);
      const availableSeatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1).filter((n) => !bookedSet.has(n));
      return {
        ...t,
        total_seats: totalSeats,
        available_seats: availableSeatNumbers.length,
        booked_seats: bookedSeats,
        female_seats: femaleSeats,
        available_seat_numbers: availableSeatNumbers
      };
    });

    res.json({ trips });
  });

  router.post('/intercity/book', allowGuestOrAuth, async (req, res) => {
    const schema = z.object({
      tripId: z.string(),
      passengerName: z.string().min(2),
      passengerPhone: z.string().optional(),
      passengerEmail: z.string().email().optional(),
      passengerGender: z.string().optional(),
      nextOfKinName: z.string().optional(),
      nextOfKinPhone: z.string().optional(),
      travelInsurance: z.boolean().optional(),
      extraLuggage: z.boolean().optional(),
      promoCode: z.string().optional(),
      seatNumber: z.number().int().min(1).max(30).optional(),
      seatNumbers: z.array(z.number().int().min(1).max(30)).min(1).max(24).optional(),
      passengers: z
        .array(
          z.object({
            name: z.string().min(1),
            gender: z.string().optional()
          })
        )
        .optional(),
      paymentMethod: z.string().default('paystack_card'),
      callbackUrl: z.string().url().optional(),
      includePickupRide: z
        .object({
          pickupAddress: z.string(),
          postalCode: z.string().optional(),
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
    const trip = db
      .prepare(
        `SELECT t.*, u.full_name AS driver_name, u.phone AS driver_phone, COALESCE(dp.rating_avg, 4.9) AS driver_rating, COALESCE(t.plate_number, v.plate_number) AS vehicle_plate
         FROM intercity_trips t
         LEFT JOIN users u ON u.id = t.driver_user_id
         LEFT JOIN driver_profiles dp ON dp.user_id = t.driver_user_id
         LEFT JOIN vehicles v ON v.driver_user_id = t.driver_user_id
         WHERE t.id = ? AND t.status != 'retired'`
      )
      .get(parsed.data.tripId) as
      | {
          id: string;
          route_name: string;
          origin_city: string;
          origin_terminal: string;
          destination_city: string;
          destination_terminal: string;
          vehicle_type: string;
          departure_time: string;
          fare_ngn: number;
          total_seats: number;
          available_seats: number;
          driver_name?: string;
          driver_phone?: string;
          driver_rating?: number;
          vehicle_plate?: string;
        }
      | undefined;
    if (!trip) {
      res.status(404).json({ error: 'Intercity trip not found' });
      return;
    }

    const totalSeats = Number(trip.total_seats || 5);
    const existingRows = db
      .prepare("SELECT seat_number FROM intercity_bookings WHERE trip_id = ? AND payment_status != 'cancelled'")
      .all(trip.id) as Array<{ seat_number: number }>;
    const bookedSet = new Set(existingRows.map((r) => Number(r.seat_number)));
    const availableSeatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1).filter((n) => !bookedSet.has(n));

    if (availableSeatNumbers.length === 0) {
      res.status(400).json({ error: 'No seats available on this trip' });
      return;
    }

    let chosenSeats: number[] = [];
    if (parsed.data.seatNumbers && parsed.data.seatNumbers.length > 0) {
      chosenSeats = Array.from(new Set(parsed.data.seatNumbers)).sort((a, b) => a - b);
    } else if (parsed.data.seatNumber !== undefined) {
      chosenSeats = [parsed.data.seatNumber];
    } else {
      chosenSeats = [availableSeatNumbers[0]];
    }

    for (const s of chosenSeats) {
      if (s < 1 || s > totalSeats) {
        res.status(400).json({ error: `Seat number must be between 1 and ${totalSeats}` });
        return;
      }
      if (bookedSet.has(s)) {
        res.status(409).json({
          error: `Seat ${s} is already booked. Available seats: ${availableSeatNumbers.join(', ')}`
        });
        return;
      }
    }

    // Compute City Ride Pickup distance & fee (₦300/km from origin park — Jos Old Airport or Abuja Utako)
    const originCityKey: 'Jos' | 'Abuja' = trip.origin_city === 'Abuja' ? 'Abuja' : 'Jos';
    const terminalCoords = {
      address: trip.origin_terminal,
      lat: TERMINAL_COORDS[originCityKey].lat,
      lng: TERMINAL_COORDS[originCityKey].lng
    };
    let pickupDistanceKm = 0;
    let pickupFeeNgn = 0;
    if (parsed.data.includePickupRide) {
      const resolvedPostal =
        (parsed.data.includePickupRide.postalCode
          ? resolvePostalCode(parsed.data.includePickupRide.postalCode, originCityKey)
          : null) || matchStreetToPostal(parsed.data.includePickupRide.pickupAddress, originCityKey);
      const pickupLat = resolvedPostal ? resolvedPostal.lat : parsed.data.includePickupRide.pickupLat;
      const pickupLng = resolvedPostal ? resolvedPostal.lng : parsed.data.includePickupRide.pickupLng;
      const straightKm = haversineKm(
        { lat: pickupLat, lng: pickupLng },
        { lat: terminalCoords.lat, lng: terminalCoords.lng }
      );
      pickupDistanceKm = Math.max(1, Math.round(straightKm * 1.25 * 10) / 10);
      pickupFeeNgn = Math.round(pickupDistanceKm * 300);
    }

    const seatCount = chosenSeats.length;
    const baseSubtotal = trip.fare_ngn * seatCount;
    const groupDiscountNgn = seatCount >= 5 ? Math.round(baseSubtotal * 0.05) : 0;
    const insuranceFee = parsed.data.travelInsurance ? 500 * seatCount : 0;
    const luggageFee = parsed.data.extraLuggage ? 1500 * seatCount : 0;
    const promoUpper = (parsed.data.promoCode || '').trim().toUpperCase();
    let promoDiscountNgn = 0;
    if (promoUpper === 'GOSA10' || promoUpper === 'NOVARA10') {
      promoDiscountNgn = Math.min(3000 * seatCount, Math.round(baseSubtotal * 0.1));
    }
    const totalDiscountNgn = groupDiscountNgn + promoDiscountNgn;
    const totalFareNgn = Math.max(0, baseSubtotal + pickupFeeNgn + insuranceFee + luggageFee - totalDiscountNgn);
    const perSeatFareNgn = Math.round(Math.max(0, baseSubtotal + insuranceFee + luggageFee - totalDiscountNgn) / seatCount);
    const perSeatDiscountNgn = Math.round(totalDiscountNgn / seatCount);

    const itineraryId = `ITIN-${Date.now().toString(36).toUpperCase()}`;
    const primaryBookingId = uuid();
    const paystackRef = `NV-IC-${primaryBookingId.slice(0, 8).toUpperCase()}-${Date.now()}`;
    const payerEmail = parsed.data.passengerEmail || req.user!.email;
    const isPayAtTerminal = parsed.data.paymentMethod === 'pay_at_terminal';

    let paystackCheckout: { authorizationUrl: string; reference: string; mode: 'live' | 'sandbox' };
    try {
      paystackCheckout = await initializeCheckout({
        email: payerEmail,
        amountNgn: totalFareNgn,
        reference: paystackRef,
        callbackUrl: parsed.data.callbackUrl,
        metadata: {
          intercityBookingId: primaryBookingId,
          itineraryId,
          tripId: trip.id,
          seatNumbers: chosenSeats,
          seatCount,
          passengerName: parsed.data.passengerName
        }
      });
    } catch (err) {
      res.status(502).json({ error: `Paystack initialization error: ${(err as Error).message}` });
      return;
    }

    const initialPaymentStatus = isPayAtTerminal ? 'reserved_terminal' : 'pending_payment';
    const insertBooking = db.prepare(
      `INSERT INTO intercity_bookings
       (id, itinerary_id, trip_id, customer_user_id, passenger_name, passenger_phone, passenger_email, passenger_gender, next_of_kin_name, next_of_kin_phone, seat_number, ticket_code, fare_ngn, travel_insurance, extra_luggage, promo_code, discount_ngn, payment_method, payment_status, payment_reference)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const createdIds: string[] = [];
    chosenSeats.forEach((seatNum, idx) => {
      const bId = idx === 0 ? primaryBookingId : uuid();
      const tCode = `NVT-${Math.floor(100000 + Math.random() * 900000)}`;
      const coPax = parsed.data.passengers?.[idx];
      const paxName = coPax?.name?.trim() || (idx === 0 ? parsed.data.passengerName : `${parsed.data.passengerName} (Guest ${idx + 1})`);
      const paxGender = coPax?.gender || parsed.data.passengerGender || null;
      insertBooking.run(
        bId,
        itineraryId,
        trip.id,
        req.user!.id,
        paxName,
        parsed.data.passengerPhone || null,
        payerEmail,
        paxGender,
        parsed.data.nextOfKinName || null,
        parsed.data.nextOfKinPhone || null,
        seatNum,
        tCode,
        perSeatFareNgn,
        parsed.data.travelInsurance ? 1 : 0,
        parsed.data.extraLuggage ? 1 : 0,
        promoUpper || null,
        perSeatDiscountNgn,
        parsed.data.paymentMethod,
        initialPaymentStatus,
        paystackCheckout.reference
      );
      createdIds.push(bId);
    });

    const bookingId = primaryBookingId;
    db.prepare('UPDATE intercity_trips SET available_seats = ? WHERE id = ?').run(Math.max(0, availableSeatNumbers.length - seatCount), trip.id);

    // Optional linked local ride segment from home to origin terminal (₦300/km)
    let pickupRide = null;
    if (parsed.data.includePickupRide) {
      const stops = [
        { address: parsed.data.includePickupRide.pickupAddress || 'Doorstep Pickup', lat: parsed.data.includePickupRide.pickupLat, lng: parsed.data.includePickupRide.pickupLng },
        { address: terminalCoords.address, lat: terminalCoords.lat, lng: terminalCoords.lng }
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
      ).run(rideId, reqId, `NVR-ITIN-${Math.floor(1000 + Math.random() * 9000)}`, req.user!.id, trip.origin_city, pin, parsed.data.paymentMethod, pickupFeeNgn, JSON.stringify({ itineraryId, linkedIntercityBookingId: bookingId, pickupDistanceKm, ratePerKmNgn: 300 }));
      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 0, \'pickup\', ?, ?, ?)').run(uuid(), rideId, stops[0].address, stops[0].lat, stops[0].lng);
      db.prepare('INSERT INTO ride_stops (id, ride_id, stop_order, stop_type, address, lat, lng) VALUES (?, ?, 1, \'destination\', ?, ?, ?)').run(uuid(), rideId, stops[1].address, stops[1].lat, stops[1].lng);
      dispatchRideOffers(rideId);
      pickupRide = db.prepare('SELECT * FROM rides WHERE id = ?').get(rideId);
    }

    const bookings = db
      .prepare(
        `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type,
                u.full_name AS driver_name, u.phone AS driver_phone, COALESCE(dp.rating_avg, 4.9) AS driver_rating, COALESCE(t.plate_number, v.plate_number) AS vehicle_plate
         FROM intercity_bookings b
         JOIN intercity_trips t ON t.id = b.trip_id
         LEFT JOIN users u ON u.id = t.driver_user_id
         LEFT JOIN driver_profiles dp ON dp.user_id = t.driver_user_id
         LEFT JOIN vehicles v ON v.driver_user_id = t.driver_user_id
         WHERE b.itinerary_id = ?
         ORDER BY b.seat_number ASC`
      )
      .all(itineraryId);
    res.status(201).json({
      itineraryId,
      booking: bookings[0],
      bookings,
      seatCount,
      groupDiscountNgn,
      pickupDistanceKm,
      pickupFeeNgn,
      pickupRide,
      paystack: {
        authorizationUrl: paystackCheckout.authorizationUrl,
        reference: paystackCheckout.reference,
        mode: paystackCheckout.mode,
        amountNgn: totalFareNgn,
        email: payerEmail
      },
      ...(req.autoGuestToken ? { guestToken: req.autoGuestToken, guestUser: req.user } : {})
    });
  });

  // Self-service Manage Booking & Public Ticket Verification (Design Concept Page 9)
  router.get('/intercity/lookup', (req, res) => {
    const ref = String(req.query.ref || '').trim().toUpperCase();
    if (!ref) {
      res.status(400).json({ error: 'Enter a booking reference or ticket code (e.g. NVT-123456)' });
      return;
    }
    const db = getDb();
    const booking = db
      .prepare(
        `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type, t.total_seats,
                u.full_name AS driver_name, u.phone AS driver_phone, COALESCE(dp.rating_avg, 4.9) AS driver_rating, COALESCE(t.plate_number, v.plate_number) AS vehicle_plate
         FROM intercity_bookings b
         JOIN intercity_trips t ON t.id = b.trip_id
         LEFT JOIN users u ON u.id = t.driver_user_id
         LEFT JOIN driver_profiles dp ON dp.user_id = t.driver_user_id
         LEFT JOIN vehicles v ON v.driver_user_id = t.driver_user_id
         WHERE UPPER(b.ticket_code) = ? OR UPPER(b.itinerary_id) = ?`
      )
      .get(ref, ref) as (Record<string, unknown> & { trip_id: string; total_seats: number; fare_ngn: number }) | undefined;

    if (!booking) {
      res.status(404).json({ error: `No booking found for reference ${ref}` });
      return;
    }
    // Verify / Resume Booking: when a phone number is given it must match the passenger on the booking
    const lookupPhone = String(req.query.phone || '').trim();
    if (lookupPhone && booking.passenger_phone && !samePhone(lookupPhone, String(booking.passenger_phone))) {
      res.status(404).json({ error: `No booking found for reference ${ref} with that phone number` });
      return;
    }

    const bookedRows = db
      .prepare("SELECT seat_number FROM intercity_bookings WHERE trip_id = ? AND payment_status != 'cancelled'")
      .all(booking.trip_id) as Array<{ seat_number: number }>;
    const bookedSet = new Set(bookedRows.map((r) => Number(r.seat_number)));
    const totalSeats = Number(booking.total_seats || 5);
    const availableSeatNumbers = Array.from({ length: totalSeats }, (_, i) => i + 1).filter((n) => !bookedSet.has(n));

    res.json({
      verified: true,
      booking,
      availableSeatNumbers,
      policies: {
        rescheduleFeeNgn: 2000,
        cancelRefundPct: 90,
        estimatedRefundNgn: Math.round(Number(booking.fare_ngn || 0) * 0.9)
      }
    });
  });

  router.post('/intercity/bookings/:id/change-seat', (req, res) => {
    const newSeat = Number(req.body?.seatNumber);
    const db = getDb();
    const booking = db
      .prepare('SELECT b.*, t.total_seats FROM intercity_bookings b JOIN intercity_trips t ON t.id = b.trip_id WHERE b.id = ?')
      .get(String(req.params.id)) as { id: string; trip_id: string; seat_number: number; total_seats: number; payment_status: string } | undefined;
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (booking.payment_status === 'cancelled') {
      res.status(400).json({ error: 'Cannot change seat on a cancelled booking' });
      return;
    }
    if (!Number.isInteger(newSeat) || newSeat < 1 || newSeat > booking.total_seats) {
      res.status(400).json({ error: `Seat number must be between 1 and ${booking.total_seats}` });
      return;
    }
    const conflict = db
      .prepare("SELECT id FROM intercity_bookings WHERE trip_id = ? AND seat_number = ? AND payment_status != 'cancelled' AND id != ?")
      .get(booking.trip_id, newSeat, booking.id);
    if (conflict) {
      res.status(409).json({ error: `Seat #${newSeat} is already booked` });
      return;
    }
    db.prepare('UPDATE intercity_bookings SET seat_number = ? WHERE id = ?').run(newSeat, booking.id);
    const updated = db.prepare('SELECT * FROM intercity_bookings WHERE id = ?').get(booking.id);
    res.json({ updated: true, booking: updated });
  });

  router.post('/intercity/bookings/:id/cancel', (req, res) => {
    const db = getDb();
    const booking = db
      .prepare('SELECT b.*, t.total_seats FROM intercity_bookings b JOIN intercity_trips t ON t.id = b.trip_id WHERE b.id = ?')
      .get(String(req.params.id)) as { id: string; trip_id: string; fare_ngn: number; total_seats: number; payment_status: string } | undefined;
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (booking.payment_status === 'cancelled') {
      res.status(400).json({ error: 'Booking is already cancelled' });
      return;
    }
    const refundAmount = Math.round(Number(booking.fare_ngn || 0) * 0.9);
    db.prepare("UPDATE intercity_bookings SET payment_status = 'cancelled', refund_status = 'approved', refund_amount_ngn = ? WHERE id = ?").run(
      refundAmount,
      booking.id
    );
    const bookedCount = (
      db.prepare("SELECT COUNT(*) as c FROM intercity_bookings WHERE trip_id = ? AND payment_status != 'cancelled'").get(booking.trip_id) as {
        c: number;
      }
    ).c;
    db.prepare('UPDATE intercity_trips SET available_seats = ? WHERE id = ?').run(Math.max(0, booking.total_seats - bookedCount), booking.trip_id);
    const updated = db.prepare('SELECT * FROM intercity_bookings WHERE id = ?').get(booking.id);
    res.json({ cancelled: true, refundAmountNgn: refundAmount, refundStatus: 'approved', booking: updated });
  });

  // Resume Booking: re-open Paystack checkout for a booking that was reserved but never paid
  router.post('/intercity/bookings/:id/resume-payment', async (req, res) => {
    const schema = z.object({ phone: z.string().optional(), callbackUrl: z.string().url().optional() });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid resume payment request' });
      return;
    }
    const db = getDb();
    const booking = db.prepare('SELECT * FROM intercity_bookings WHERE id = ?').get(req.params.id) as
      | { id: string; payment_status: string; payment_reference: string | null; passenger_phone: string | null; passenger_email: string | null; passenger_name: string; customer_user_id: string; itinerary_id: string | null; trip_id: string }
      | undefined;
    if (!booking) {
      res.status(404).json({ error: 'Booking not found' });
      return;
    }
    if (booking.passenger_phone && !samePhone(parsed.data.phone, booking.passenger_phone)) {
      res.status(403).json({ error: 'Enter the passenger phone number used for this booking to resume payment' });
      return;
    }
    if (!['pending_payment', 'reserved_terminal'].includes(booking.payment_status)) {
      res.status(409).json({ error: `This booking is already ${booking.payment_status.replace(/_/g, ' ')} — nothing to pay` });
      return;
    }
    const group = (
      booking.payment_reference
        ? db.prepare("SELECT id, fare_ngn, seat_number FROM intercity_bookings WHERE payment_reference = ? AND payment_status != 'cancelled'").all(booking.payment_reference)
        : db.prepare('SELECT id, fare_ngn, seat_number FROM intercity_bookings WHERE id = ?').all(booking.id)
    ) as Array<{ id: string; fare_ngn: number; seat_number: number }>;
    let amountNgn = group.reduce((sum, b) => sum + Number(b.fare_ngn || 0), 0);
    if (booking.itinerary_id) {
      const pickup = db
        .prepare("SELECT estimated_fare_ngn FROM rides WHERE metadata_json LIKE ? AND status != 'cancelled'")
        .get(`%"itineraryId":"${booking.itinerary_id}"%`) as { estimated_fare_ngn: number } | undefined;
      if (pickup) amountNgn += Number(pickup.estimated_fare_ngn || 0);
    }
    const payer = db.prepare('SELECT email FROM users WHERE id = ?').get(booking.customer_user_id) as { email: string } | undefined;
    const email = booking.passenger_email || payer?.email || 'guest@novararide.ng';
    const newRef = `NV-IC-${booking.id.slice(0, 8).toUpperCase()}-${Date.now()}`;
    try {
      const checkout = await initializeCheckout({
        email,
        amountNgn,
        reference: newRef,
        callbackUrl: parsed.data.callbackUrl,
        metadata: { intercityBookingId: booking.id, itineraryId: booking.itinerary_id, tripId: booking.trip_id, resumed: true, seatNumbers: group.map((g) => g.seat_number) }
      });
      const setRef = db.prepare("UPDATE intercity_bookings SET payment_reference = ?, payment_status = 'pending_payment' WHERE id = ?");
      for (const g of group) setRef.run(checkout.reference, g.id);
      res.json({ authorizationUrl: checkout.authorizationUrl, reference: checkout.reference, mode: checkout.mode, amountNgn, seatNumbers: group.map((g) => g.seat_number) });
    } catch (err) {
      res.status(502).json({ error: `Paystack initialization error: ${(err as Error).message}` });
    }
  });

  router.post('/intercity/verify-payment', optionalAuth, async (req, res) => {
    const reference = String(req.body?.reference || '').trim();
    if (!reference) {
      res.status(400).json({ error: 'Paystack payment reference is required' });
      return;
    }
    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM intercity_bookings WHERE payment_reference = ?')
      .all(reference) as Array<{ id: string }>;
    if (existing.length === 0) {
      res.status(404).json({ error: 'No intercity booking found for that Paystack reference' });
      return;
    }
    try {
      const verification = await verifyTransaction(reference);
      db.prepare("UPDATE intercity_bookings SET payment_status = 'paid' WHERE payment_reference = ?").run(reference);
      const updatedList = db
        .prepare(
          `SELECT b.*, t.route_name, t.origin_city, t.origin_terminal, t.destination_city, t.destination_terminal, t.departure_time, t.vehicle_type,
                  u.full_name AS driver_name, u.phone AS driver_phone, COALESCE(dp.rating_avg, 4.9) AS driver_rating, COALESCE(t.plate_number, v.plate_number) AS vehicle_plate
           FROM intercity_bookings b
           JOIN intercity_trips t ON t.id = b.trip_id
           LEFT JOIN users u ON u.id = t.driver_user_id
           LEFT JOIN driver_profiles dp ON dp.user_id = t.driver_user_id
           LEFT JOIN vehicles v ON v.driver_user_id = t.driver_user_id
           WHERE b.payment_reference = ?
           ORDER BY b.seat_number ASC`
        )
        .all(reference);
      res.json({ verified: true, mode: verification.mode, channel: verification.channel, booking: updatedList[0], bookings: updatedList });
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
      notes: z.string().optional(),
      contactName: z.string().optional(),
      contactPhone: z.string().optional(),
      contactEmail: z.string().email().optional().or(z.literal('')),
      serviceType: z
        .enum(['car_hire', 'airport_pickup', 'armed_escort', 'corporate_leasing', 'logistics_dispatch'])
        .default('car_hire'),
      departureTime: z.string().optional(),
      returnDate: z.string().optional(),
      armedEscort: z.boolean().optional()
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
      `INSERT INTO charter_requests (id, customer_user_id, city, vehicle_type, pickup_address, destination_address, trip_date, duration_hours, passengers, notes, status,
         contact_name, contact_phone, contact_email, service_type, departure_time, return_date, armed_escort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'requested', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.user!.id,
      d.city,
      d.vehicleType,
      d.pickupAddress,
      d.destinationAddress,
      d.tripDate,
      d.durationHours,
      d.passengers,
      d.notes || null,
      d.contactName || null,
      d.contactPhone || null,
      d.contactEmail || null,
      d.serviceType,
      d.departureTime || null,
      d.returnDate || null,
      d.armedEscort || d.serviceType === 'armed_escort' ? 1 : 0
    );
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
