import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as ioClient } from 'socket.io-client';
import { resetDbForTests, getDb } from '../src/db/database.js';
import { createApp } from '../src/app.js';
import { initRealtime } from '../src/realtime/socket.js';
import { sweepStaleDrivers } from '../src/modules/dispatch/dispatch.service.js';
import { signSandboxWebhook } from '../src/modules/payments/gateway.service.js';

let server: http.Server;
let baseUrl = '';

async function req<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

async function login(email: string, password = 'novara123'): Promise<string> {
  const res = await req<{ token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email, password }
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return res.data.token;
}

test.before(async () => {
  resetDbForTests();
  const app = createApp();
  server = http.createServer(app);
  initRealtime(server);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('PRD Section 66 — Full Ride-Hailing, Dispatch, Security, Ledger & Intercity Acceptance Suite', async (t) => {
  const customerToken = await login('customer@novara.ng');
  const driver1Token = await login('driver@novara.ng');
  const adminToken = await login('admin@novara.ng');

  await t.test('1 & 2. Pickup/destination geofence validation & configurable fare calculation', async () => {
    // Reject outside Jos geofence
    const badGeo = await req('/api/rides/estimate', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        stops: [
          { address: 'Lagos Island', lat: 6.4549, lng: 3.3947 },
          { address: 'Ikeja', lat: 6.6018, lng: 3.3515 }
        ]
      }
    });
    assert.equal(badGeo.status, 400);

    // Valid Jos route
    const est = await req<{ estimate: { totalEstimated: number; dynamicPricingActive: boolean; distanceKm: number } }>('/api/rides/estimate', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(est.status, 200);
    assert.ok(est.data.estimate.totalEstimated >= 1200);
    assert.equal(est.data.estimate.dynamicPricingActive, false, 'Dynamic pricing must be disabled by default');
  });

  await t.test('17 & 19. Unapproved drivers cannot go online/accept rides & sensitive documents are not public', async () => {
    // Register a new unapproved driver
    const reg = await req<{ token: string }>('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Unapproved Applicant',
        email: 'unapproved@novara.ng',
        phone: '+2348099900011',
        password: 'password123',
        role: 'driver',
        preferredCity: 'Jos'
      }
    });
    assert.equal(reg.status, 201);
    const unapprovedToken = reg.data.token;

    const onlineRes = await req('/api/driver/online', { method: 'POST', token: unapprovedToken, body: { city: 'Jos', lat: 9.91, lng: 8.89 } });
    assert.equal(onlineRes.status, 403, 'Unapproved driver must not be allowed online');

    // Upload a private document
    const docRes = await req<{ document: { id: string } }>('/api/driver/documents', {
      method: 'POST',
      token: unapprovedToken,
      body: { docType: 'government_id', fileName: 'nin-card.pdf' }
    });
    assert.equal(docRes.status, 201);
    const docId = docRes.data.document.id;

    // Unauthenticated access rejected
    const pubDoc = await req(`/api/driver/documents/${docId}`);
    assert.equal(pubDoc.status, 401);

    // Another driver cannot view it
    const otherDoc = await req(`/api/driver/documents/${docId}`, { token: driver1Token });
    assert.equal(otherDoc.status, 403);

    // Admin can view it
    const adminDoc = await req(`/api/driver/documents/${docId}`, { token: adminToken });
    assert.equal(adminDoc.status, 200);
  });

  let completedRideId = '';
  let ridePin = '';

  await t.test('3, 4, 5, 6, 7, 8, 9, 10, 11, 12. Full atomic dispatch, live tracking, PIN gate, completion, idempotent settlement & ratings', async () => {
    // Add a second approved online driver in Jos to test atomic single-winner acceptance
    const d2Reg = await req<{ token: string; user: { id: string } }>('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Second Jos Driver',
        email: 'josdriver2@novara.ng',
        phone: '+2348099900022',
        password: 'password123',
        role: 'driver',
        preferredCity: 'Jos'
      }
    });
    const d2Token = d2Reg.data.token;
    const d2Id = d2Reg.data.user.id;
    await req('/api/driver/onboarding', {
      method: 'POST',
      token: d2Token,
      body: {
        operatingModel: 'independent_driver',
        residentialAddress: 'Bukuru, Jos',
        governmentIdNumber: 'NIN-77889900',
        driversLicenseNumber: 'JOS-DL-7788',
        driversLicenseExpiry: '2029-12-31',
        bankName: 'UBA',
        bankAccountNumber: '2011223344',
        bankAccountName: 'Second Jos Driver',
        emergencyContactName: 'Next Of Kin',
        emergencyContactPhone: '+2348099900099',
        preferredCity: 'Jos',
        vehicle: {
          plateNumber: 'JOS-992-NV',
          make: 'Toyota',
          model: 'Corolla',
          year: 2020,
          color: 'White',
          seats: 4,
          categoryCodes: ['economy', 'comfort'],
          insuranceExpiry: '2029-12-31',
          registrationExpiry: '2029-12-31'
        }
      }
    });
    await req(`/api/admin/driver-applications/${d2Id}`, { method: 'PATCH', token: adminToken, body: { status: 'approved' } });
    await req('/api/driver/online', { method: 'POST', token: d2Token, body: { city: 'Jos', lat: 9.8600, lng: 8.8980, accuracyMeters: 10 } });
    await req('/api/driver/online', { method: 'POST', token: driver1Token, body: { city: 'Jos', lat: 9.8550, lng: 8.9000, accuracyMeters: 10 } });

    // Customer requests a ride
    const reqRes = await req<{ ride: { id: string; verification_pin: string }; dispatch: { offersCount: number } }>('/api/rides/request', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        paymentMethod: 'debit_card',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(reqRes.status, 201);
    assert.ok(reqRes.data.dispatch.offersCount >= 2, 'Both eligible Jos drivers should receive offers');
    completedRideId = reqRes.data.ride.id;
    ridePin = reqRes.data.ride.verification_pin;

    // Fetch offers for both drivers
    const o1 = await req<{ offers: Array<{ id: string; pickup_address: string }> }>('/api/driver/ride-offers', { token: driver1Token });
    const o2 = await req<{ offers: Array<{ id: string }> }>('/api/driver/ride-offers', { token: d2Token });
    assert.ok(o1.data.offers.length >= 1);
    assert.ok(o1.data.offers[0].pickup_address.includes('Rayfield'));
    assert.ok(o2.data.offers.length >= 1);

    // Driver 1 accepts -> wins; Driver 2 tries to accept same ride -> MUST fail atomically (409)
    const acc1 = await req(`/api/driver/ride-offers/${o1.data.offers[0].id}/accept`, { method: 'POST', token: driver1Token });
    assert.equal(acc1.status, 200);
    const acc2 = await req(`/api/driver/ride-offers/${o2.data.offers[0].id}/accept`, { method: 'POST', token: d2Token });
    assert.equal(acc2.status, 409, 'Only one driver can accept the same ride');

    // Customer sees assigned driver details
    const custRide = await req<{ ride: { driver: { full_name: string; plate_number: string } } }>(`/api/rides/${completedRideId}`, { token: customerToken });
    assert.equal(custRide.data.ride.driver.full_name, 'Ibrahim Musa');
    assert.equal(custRide.data.ride.driver.plate_number, 'JOS-406-NV');

    // Live location update via Socket.IO
    const socket = ioClient(baseUrl, { auth: { token: customerToken } });
    const receivedLoc = new Promise<{ lat: number; lng: number }>((resolve) => {
      socket.on('ride:location', (loc: { lat: number; lng: number }) => resolve(loc));
    });
    await new Promise<void>((resolve) =>
      socket.on('connect', () => {
        socket.emit('ride:join', completedRideId, () => resolve());
      })
    );
    const locPost = await req('/api/driver/location', {
      method: 'POST',
      token: driver1Token,
      body: { lat: 9.8535, lng: 8.9015, accuracyMeters: 12 }
    });
    assert.equal(locPost.status, 200);
    const locEvent = await receivedLoc;
    assert.equal(locEvent.lat, 9.8535);
    socket.disconnect();

    // Driver cannot start ride BEFORE PIN verification
    await req(`/api/driver/rides/${completedRideId}/arrived`, { method: 'POST', token: driver1Token });
    const startWithoutPin = await req(`/api/driver/rides/${completedRideId}/start`, { method: 'POST', token: driver1Token });
    assert.equal(startWithoutPin.status, 400, 'Ride must not start before PIN verification');

    // Wrong PIN rejected, correct PIN succeeds
    const badPin = await req(`/api/driver/rides/${completedRideId}/verify-pin`, { method: 'POST', token: driver1Token, body: { pin: '0000' } });
    assert.equal(badPin.status, 400);
    const goodPin = await req(`/api/driver/rides/${completedRideId}/verify-pin`, { method: 'POST', token: driver1Token, body: { pin: ridePin } });
    assert.equal(goodPin.status, 200);

    // Now start & complete with 6 minutes waiting time (triggers waiting surcharge + explanation)
    const startOk = await req(`/api/driver/rides/${completedRideId}/start`, { method: 'POST', token: driver1Token });
    assert.equal(startOk.status, 200);
    const comp = await req<{ finalFare: number; fareDifferenceReason: string | null }>(`/api/driver/rides/${completedRideId}/complete`, {
      method: 'POST',
      token: driver1Token,
      body: { waitingMinutes: 6 }
    });
    assert.equal(comp.status, 200);
    assert.ok(comp.data.finalFare > 0);
    assert.ok(comp.data.fareDifferenceReason?.includes('Waiting time'));

    // Pay online + send DUPLICATE payment event -> must NOT duplicate driver earnings
    const pay1 = await req<{ settlement: { alreadySettled: boolean; platformCommission: number; driverEarnings: number } }>(`/api/rides/${completedRideId}/pay`, {
      method: 'POST',
      token: customerToken,
      body: { paymentMethod: 'debit_card', paymentEventId: 'evt-1' }
    });
    assert.equal(pay1.status, 200);
    assert.equal(pay1.data.settlement.alreadySettled, false);
    assert.equal(pay1.data.settlement.platformCommission + pay1.data.settlement.driverEarnings, comp.data.finalFare);

    const earnAfter1 = await req<{ balance: { available_earnings_ngn: number } }>('/api/driver/earnings', { token: driver1Token });
    const payDup = await req<{ settlement: { alreadySettled: boolean } }>(`/api/rides/${completedRideId}/pay`, {
      method: 'POST',
      token: customerToken,
      body: { paymentMethod: 'debit_card', paymentEventId: 'evt-1-duplicate' }
    });
    assert.equal(payDup.data.settlement.alreadySettled, true);
    const earnAfter2 = await req<{ balance: { available_earnings_ngn: number } }>('/api/driver/earnings', { token: driver1Token });
    assert.equal(earnAfter2.data.balance.available_earnings_ngn, earnAfter1.data.balance.available_earnings_ngn, 'Duplicate payment must not duplicate earnings');

    // Customer & driver submit ratings
    const rCust = await req(`/api/rides/${completedRideId}/rate`, { method: 'POST', token: customerToken, body: { stars: 5, comment: 'Smooth ride' } });
    assert.equal(rCust.status, 201);
    const rDrv = await req(`/api/rides/${completedRideId}/rate`, { method: 'POST', token: driver1Token, body: { stars: 5, comment: 'Great passenger' } });
    assert.equal(rDrv.status, 201);
  });

  await t.test('10 & 20. Cash vs Online distinction & Payout request + reconciliation', async () => {
    // Request a cash ride & complete with cash confirmation
    const cashReq = await req<{ ride: { id: string; verification_pin: string } }>('/api/rides/request', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        paymentMethod: 'cash',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    const offers = await req<{ offers: Array<{ id: string }> }>('/api/driver/ride-offers', { token: driver1Token });
    await req(`/api/driver/ride-offers/${offers.data.offers[0].id}/accept`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${cashReq.data.ride.id}/arrived`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${cashReq.data.ride.id}/verify-pin`, { method: 'POST', token: driver1Token, body: { pin: cashReq.data.ride.verification_pin } });
    await req(`/api/driver/rides/${cashReq.data.ride.id}/start`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${cashReq.data.ride.id}/complete`, { method: 'POST', token: driver1Token, body: { confirmCashPayment: true } });

    const earnings = await req<{ balance: { cash_collections_ngn: number; outstanding_commission_ngn: number; available_earnings_ngn: number } }>('/api/driver/earnings', { token: driver1Token });
    assert.ok(earnings.data.balance.cash_collections_ngn > 0, 'Cash collection must be recorded');
    assert.ok(earnings.data.balance.outstanding_commission_ngn > 0, 'Commission owed from cash ride must be tracked');
    assert.ok(earnings.data.balance.available_earnings_ngn >= 1000);

    // Driver requests payout -> Admin pays & reconciles
    const payoutReq = await req<{ payout: { id: string } }>('/api/driver/payouts/request', {
      method: 'POST',
      token: driver1Token,
      body: { amountNgn: 1000 }
    });
    assert.equal(payoutReq.status, 201);
    const paid = await req<{ payout: { status: string } }>(`/api/admin/payouts/${payoutReq.data.payout.id}/action`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'approve_and_pay' }
    });
    assert.equal(paid.data.payout.status, 'paid');
    const rec = await req<{ payout: { reconciled: number } }>(`/api/admin/payouts/${payoutReq.data.payout.id}/action`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'reconcile' }
    });
    assert.equal(rec.data.payout.reconciled, 1);
  });

  await t.test('14, 15, 16, 18. Stale detection, offline tracking stop, driver cancel recovery & no-driver scenario', async () => {
    // Going offline stops location tracking
    const off = await req('/api/driver/offline', { method: 'POST', token: driver1Token });
    assert.equal(off.status, 200);
    const locWhileOffline = await req('/api/driver/location', {
      method: 'POST',
      token: driver1Token,
      body: { lat: 9.91, lng: 8.89, accuracyMeters: 10 }
    });
    assert.equal(locWhileOffline.status, 400, 'Location updates must be rejected while offline');

    // Bring driver 1 back online, then age their timestamp to verify stale-location detection
    await req('/api/driver/online', { method: 'POST', token: driver1Token, body: { city: 'Jos', lat: 9.91, lng: 8.89 } });
    getDb().prepare(`UPDATE driver_availability SET last_location_at = '2020-01-01T00:00:00Z' WHERE driver_user_id = 'u-driver-1'`).run();
    const swept = sweepStaleDrivers();
    assert.ok(swept.staleCount >= 1, 'Stale driver location must be detected');

    // Take all Jos drivers offline -> verify no_driver_available scenario
    getDb().prepare(`UPDATE driver_availability SET is_online = 0, is_available = 0 WHERE city = 'Jos'`).run();
    const noDriverRes = await req<{ ride: { status: string } }>('/api/rides/request', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        paymentMethod: 'cash',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(noDriverRes.data.ride.status, 'no_driver_available');
  });

  await t.test('13 & 21. Admin monitoring + Shared customer account across Intercity & Ride-Hailing', async () => {
    const metrics = await req<{ completedRides: number }>('/api/admin/metrics', { token: adminToken });
    assert.equal(metrics.status, 200);
    assert.ok(metrics.data.completedRides >= 2);

    // Same customer books Jos -> Abuja Sienna with linked local pickup ride
    await req('/api/driver/online', { method: 'POST', token: driver1Token, body: { city: 'Jos', lat: 9.855, lng: 8.9 } });
    const itin = await req<{
      itineraryId: string;
      booking: { ticket_code: string };
      pickupRide: { id: string };
      pickupDistanceKm: number;
      pickupFeeNgn: number;
      paystack: { reference: string; authorizationUrl: string; mode: string; amountNgn: number };
    }>('/api/mobility/intercity/book', {
      method: 'POST',
      token: customerToken,
      body: {
        tripId: 'trip-jos-abj-1',
        passengerName: 'Chinedu Okafor',
        passengerEmail: 'customer@novara.ng',
        seatNumber: 2,
        includePickupRide: { pickupAddress: 'Rayfield, Jos', pickupLat: 9.8524, pickupLng: 8.9022 }
      }
    });
    assert.equal(itin.status, 201);
    assert.ok(itin.data.booking.ticket_code.startsWith('NVT-'));
    assert.ok(itin.data.pickupRide.id);
    assert.ok(itin.data.pickupDistanceKm > 0);
    assert.equal(itin.data.pickupFeeNgn, Math.round(itin.data.pickupDistanceKm * 300));
    assert.equal(itin.data.paystack.amountNgn, 22000 + itin.data.pickupFeeNgn);
    assert.ok(itin.data.paystack.reference.startsWith('NV-IC-'));

    // Verify Paystack payment confirmation marks ticket paid
    const verifyPs = await req<{ verified: boolean; booking: { payment_status: string } }>('/api/mobility/intercity/verify-payment', {
      method: 'POST',
      body: { reference: itin.data.paystack.reference }
    });
    assert.equal(verifyPs.status, 200);
    assert.equal(verifyPs.data.verified, true);
    assert.equal(verifyPs.data.booking.payment_status, 'paid');

    // Live seat availability reflects Seat 2 booked on 5-seat Sienna and rejects duplicate booking of Seat 2
    const tripsAfter = await req<{
      trips: Array<{ id: string; total_seats: number; booked_seats: number[]; available_seat_numbers: number[]; available_seats: number }>;
    }>('/api/mobility/intercity/trips');
    const josTrip = tripsAfter.data.trips.find((tr) => tr.id === 'trip-jos-abj-1')!;
    const busTrip = tripsAfter.data.trips.find((tr) => tr.id === 'trip-jos-abj-2')!;
    const carTrip = tripsAfter.data.trips.find((tr) => tr.id === 'trip-abj-jos-1')!;
    assert.equal(josTrip.total_seats, 5);
    assert.equal(busTrip.total_seats, 12);
    assert.equal(carTrip.total_seats, 3);
    assert.deepEqual(josTrip.booked_seats, [2]);
    assert.deepEqual(josTrip.available_seat_numbers, [1, 3, 4, 5]);
    assert.equal(josTrip.available_seats, 4);

    const dupSeat = await req<{ error: string }>('/api/mobility/intercity/book', {
      method: 'POST',
      body: {
        tripId: 'trip-jos-abj-1',
        passengerName: 'Guest Rider',
        seatNumber: 2
      }
    });
    assert.equal(dupSeat.status, 409);

    // Multi-seat group booking on 12-Seater Bus (3 seats in 1 Paystack transaction)
    const groupBook = await req<{
      seatCount: number;
      bookings: Array<{ ticket_code: string; seat_number: number }>;
      paystack: { reference: string; amountNgn: number };
    }>('/api/mobility/intercity/book', {
      method: 'POST',
      body: {
        tripId: 'trip-jos-abj-2',
        passengerName: 'Nankwat Alhassan',
        passengerPhone: '08031234567',
        seatNumbers: [3, 4, 5],
        passengers: [{ name: 'Nankwat Alhassan' }, { name: 'Grace Yakubu' }, { name: 'Musa Danjuma' }]
      }
    });
    assert.equal(groupBook.status, 201);
    assert.equal(groupBook.data.seatCount, 3);
    assert.equal(groupBook.data.bookings.length, 3);
    assert.equal(groupBook.data.paystack.amountNgn, 48000);

    const verifyGroup = await req<{ verified: boolean; bookings: Array<{ payment_status: string }> }>(
      '/api/mobility/intercity/verify-payment',
      { method: 'POST', body: { reference: groupBook.data.paystack.reference } }
    );
    assert.equal(verifyGroup.status, 200);
    assert.equal(verifyGroup.data.bookings.length, 3);
    assert.ok(verifyGroup.data.bookings.every((b) => b.payment_status === 'paid'));

    // Driver checks in intercity QR ticket
    const checkin = await req<{ checkedIn: boolean }>('/api/driver/intercity/check-in', {
      method: 'POST',
      token: driver1Token,
      body: { ticketCode: itin.data.booking.ticket_code }
    });
    assert.equal(checkin.status, 200);
    assert.equal(checkin.data.checkedIn, true);
  });

  await t.test('22. Extended APIs: Paystack HMAC webhook, signed private docs, delivery PIN, refunds, CSV & terminal ops', async () => {
    // 1. Private document upload + HMAC signed download
    const docRes = await req<{ document: { id: string }; signedDownload: { url: string } }>('/api/driver/documents', {
      method: 'POST',
      token: driver1Token,
      body: { docType: 'drivers_license', fileName: 'dl-verified.txt', contentBase64: Buffer.from('NOVARA-DL-OK').toString('base64') }
    });
    assert.equal(docRes.status, 201);
    const dlRes = await fetch(`${baseUrl}${docRes.data.signedDownload.url}`);
    assert.equal(dlRes.status, 200);
    assert.equal(await dlRes.text(), 'NOVARA-DL-OK');

    // Invalid signature rejected
    const badDl = await fetch(`${baseUrl}/api/driver/documents/${docRes.data.document.id}/download?exp=9999999999&sig=deadbeef`);
    assert.equal(badDl.status, 403);

    // 2. Parcel delivery + receiver delivery PIN verification
    await req('/api/driver/online', { method: 'POST', token: driver1Token, body: { city: 'Jos', lat: 9.855, lng: 8.9 } });
    const deliv = await req<{ ride: { id: string; verification_pin: string }; parcel: { delivery_pin: string } }>('/api/mobility/delivery/request', {
      method: 'POST',
      token: customerToken,
      body: {
        city: 'Jos',
        pickupAddress: 'Rayfield, Jos',
        pickupLat: 9.8524,
        pickupLng: 8.9022,
        deliveryAddress: 'Terminus, Jos',
        deliveryLat: 9.9182,
        deliveryLng: 8.8895,
        senderName: 'Chinedu',
        senderPhone: '+2348010000002',
        receiverName: 'Tunde',
        receiverPhone: '+2348091112222',
        parcelDescription: 'Legal envelope',
        sizeCategory: 'small',
        weightKg: 1
      }
    });
    assert.equal(deliv.status, 201);
    const delOffers = await req<{ offers: Array<{ id: string; ride_id: string }> }>('/api/driver/ride-offers', { token: driver1Token });
    const targetOffer = delOffers.data.offers.find((o) => o.ride_id === deliv.data.ride.id);
    assert.ok(targetOffer, 'Driver should receive delivery ride offer');
    await req(`/api/driver/ride-offers/${targetOffer.id}/accept`, { method: 'POST', token: driver1Token });
    const delPinOk = await req<{ deliveryVerified: boolean }>(`/api/driver/rides/${deliv.data.ride.id}/verify-delivery-pin`, {
      method: 'POST',
      token: driver1Token,
      body: { pin: deliv.data.parcel.delivery_pin }
    });
    assert.equal(delPinOk.status, 200);
    assert.equal(delPinOk.data.deliveryVerified, true);

    // 3. Paystack HMAC webhook signature check
    const badWebhook = await req('/api/payments/webhook/paystack', { method: 'POST', body: { event: 'charge.success' } });
    assert.equal(badWebhook.status, 401);
    const webhookPayload = { event: 'charge.success', data: { reference: 'ref-test-1', amount: 150000, metadata: { rideId: completedRideId } } };
    const sig = signSandboxWebhook(webhookPayload);
    const goodWebhookRes = await fetch(`${baseUrl}/api/payments/webhook/paystack`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-paystack-signature': sig },
      body: JSON.stringify(webhookPayload)
    });
    assert.equal(goodWebhookRes.status, 200);

    // 4. Admin refund + CSV operational report + Terminal departures
    const refund = await req<{ refunded: boolean }>(`/api/admin/rides/${completedRideId}/refund`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Customer goodwill refund' }
    });
    assert.equal(refund.status, 200);
    assert.equal(refund.data.refunded, true);

    const csvRes = await fetch(`${baseUrl}/api/admin/reports/csv`, { headers: { Authorization: `Bearer ${adminToken}` } });
    assert.equal(csvRes.status, 200);
    assert.ok((await csvRes.text()).includes('reference_code,city,category'));

    const termRes = await req<{ departures: Array<{ id: string }> }>('/api/terminal/departures', { token: adminToken });
    assert.equal(termRes.status, 200);
    assert.ok(termRes.data.departures.length >= 1);

    // 5. Single-host unified PWA serving (Customer PWA at / and independent Driver PWA at /driver-app/)
    const custManifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
    assert.equal(custManifestRes.status, 200);
    const custManifest = (await custManifestRes.json()) as { id: string; scope: string };
    assert.equal(custManifest.id, '/novara-customer');
    assert.equal(custManifest.scope, '/');

    const drvManifestRes = await fetch(`${baseUrl}/driver-app/manifest.webmanifest`);
    assert.equal(drvManifestRes.status, 200);
    const drvManifest = (await drvManifestRes.json()) as { id: string; scope: string };
    assert.equal(drvManifest.id, '/novara-driver');
    assert.equal(drvManifest.scope, '/driver-app/');

    // 6. Deep-link SPA fallback returns 200 HTML for both Customer PWA and Driver PWA subroutes
    const deepRide = await fetch(`${baseUrl}/ride`);
    assert.equal(deepRide.status, 200);
    assert.ok((await deepRide.text()).includes('<div id="root">'));

    const deepDriverDocs = await fetch(`${baseUrl}/driver-app/driver/documents`);
    assert.equal(deepDriverDocs.status, 200);
    assert.ok((await deepDriverDocs.text()).includes('<div id="root">'));
  });

  await t.test('23. Guest zero-registration ride booking & Registered 10-for-1 Free Ride Loyalty Program', async () => {
    // 1. Unauthenticated guest can estimate & book a ride WITHOUT registering
    const guestEst = await req<{ estimates: Array<{ totalEstimated: number }> }>('/api/rides/estimate', {
      method: 'POST',
      body: {
        city: 'Jos',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(guestEst.status, 200);
    assert.ok(guestEst.data.estimates.length >= 4);

    // Ensure driver 1 is free of any earlier test rides and online in Jos
    getDb().prepare(`UPDATE rides SET status = 'cancelled' WHERE driver_user_id = 'u-driver-1' AND status NOT IN ('paid','cancelled')`).run();
    getDb().prepare(`UPDATE driver_availability SET is_online = 1, is_available = 1, current_ride_id = NULL, location_stale = 0, last_location_at = ?, last_heartbeat_at = ? WHERE driver_user_id = 'u-driver-1'`).run(new Date().toISOString(), new Date().toISOString());

    const guestRide = await req<{
      ride: { id: string; verification_pin: string };
      guestToken: string;
      guestUser: { id: string; isGuest: boolean };
      loyalty: { enrolled: boolean; freeRideCredits: number };
    }>('/api/rides/request', {
      method: 'POST',
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        paymentMethod: 'cash',
        guestName: 'Walk-in Guest Rider',
        guestPhone: '+2348055512345',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(guestRide.status, 201);
    assert.ok(guestRide.data.guestToken, 'Guest booking must return an automatic guest session token');
    assert.equal(guestRide.data.guestUser.isGuest, true);
    assert.equal(guestRide.data.loyalty.enrolled, false);

    // Guest cannot redeem free loyalty rides without registering
    const guestRedeem = await req('/api/rides/request', {
      method: 'POST',
      token: guestRide.data.guestToken,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        redeemFreeRide: true,
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(guestRedeem.status, 403);

    // Guest upgrades in-place to a registered Novara Rewards account (preserving user ID & ride history!)
    const upgraded = await req<{ token: string; user: { id: string; isGuest: boolean }; loyalty: { enrolled: boolean } }>('/api/auth/register', {
      method: 'POST',
      token: guestRide.data.guestToken,
      body: {
        fullName: 'Upgraded Loyalty Member',
        email: 'loyaltymember@novara.ng',
        phone: '+2348055512345',
        password: 'password123',
        role: 'customer',
        preferredCity: 'Jos'
      }
    });
    assert.equal(upgraded.status, 201);
    assert.equal(upgraded.data.user.id, guestRide.data.guestUser.id, 'In-place guest upgrade must preserve user ID and ride history');
    assert.equal(upgraded.data.user.isGuest, false);
    assert.equal(upgraded.data.loyalty.enrolled, true);

    // Cancel the earlier pending guest ride so we can test 10th paid ride -> 1 Free Ride cleanly
    await req(`/api/rides/${guestRide.data.ride.id}/cancel`, { method: 'POST', token: upgraded.data.token });
    getDb().prepare(`UPDATE driver_availability SET is_online = 1, is_available = 1, current_ride_id = NULL, location_stale = 0, last_location_at = ? WHERE driver_user_id = 'u-driver-1'`).run(new Date().toISOString());

    // Set member to 9 completed paid rides, then complete & pay their 10th ride -> earns +1 Free Ride!
    getDb().prepare(`UPDATE users SET completed_paid_rides = 9, free_ride_credits = 0 WHERE id = ?`).run(upgraded.data.user.id);

    const tenthReq = await req<{ ride: { id: string; verification_pin: string } }>('/api/rides/request', {
      method: 'POST',
      token: upgraded.data.token,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        paymentMethod: 'debit_card',
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    const offers10 = await req<{ offers: Array<{ id: string; ride_id: string }> }>('/api/driver/ride-offers', { token: driver1Token });
    const off10 = offers10.data.offers.find((o) => o.ride_id === tenthReq.data.ride.id)!;
    await req(`/api/driver/ride-offers/${off10.id}/accept`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${tenthReq.data.ride.id}/arrived`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${tenthReq.data.ride.id}/verify-pin`, { method: 'POST', token: driver1Token, body: { pin: tenthReq.data.ride.verification_pin } });
    await req(`/api/driver/rides/${tenthReq.data.ride.id}/start`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${tenthReq.data.ride.id}/complete`, { method: 'POST', token: driver1Token });
    const pay10 = await req<{ settlement: { loyaltyRewardEarned: boolean } }>(`/api/rides/${tenthReq.data.ride.id}/pay`, {
      method: 'POST',
      token: upgraded.data.token
    });
    assert.equal(pay10.status, 200);
    assert.equal(pay10.data.settlement.loyaltyRewardEarned, true, '10th paid ride must unlock 1 Free Ride credit');

    const loyAfter10 = await req<{ loyalty: { completedPaidRides: number; freeRideCredits: number } }>('/api/rides/loyalty', {
      token: upgraded.data.token
    });
    assert.equal(loyAfter10.data.loyalty.completedPaidRides, 10);
    assert.equal(loyAfter10.data.loyalty.freeRideCredits, 1);

    // Redeem the 1 Free Ride on the 11th trip -> customer pays ₦0 while driver still earns net fare!
    const driverBalBefore = (await req<{ balance: { available_earnings_ngn: number } }>('/api/driver/earnings', { token: driver1Token })).data.balance.available_earnings_ngn;

    const freeReq = await req<{ ride: { id: string; verification_pin: string; estimated_fare_ngn: number } }>('/api/rides/request', {
      method: 'POST',
      token: upgraded.data.token,
      body: {
        city: 'Jos',
        categoryCode: 'economy',
        redeemFreeRide: true,
        stops: [
          { address: 'Rayfield, Jos', lat: 9.8524, lng: 8.9022 },
          { address: 'Terminus, Jos', lat: 9.9182, lng: 8.8895 }
        ]
      }
    });
    assert.equal(freeReq.status, 201);
    assert.equal(freeReq.data.ride.estimated_fare_ngn, 0, 'Redeemed loyalty free ride must cost customer ₦0');

    const offers11 = await req<{ offers: Array<{ id: string; ride_id: string }> }>('/api/driver/ride-offers', { token: driver1Token });
    const off11 = offers11.data.offers.find((o) => o.ride_id === freeReq.data.ride.id)!;
    await req(`/api/driver/ride-offers/${off11.id}/accept`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${freeReq.data.ride.id}/arrived`, { method: 'POST', token: driver1Token });
    await req(`/api/driver/rides/${freeReq.data.ride.id}/verify-pin`, { method: 'POST', token: driver1Token, body: { pin: freeReq.data.ride.verification_pin } });
    await req(`/api/driver/rides/${freeReq.data.ride.id}/start`, { method: 'POST', token: driver1Token });
    const compFree = await req<{ finalFare: number; ride: { status: string } }>(`/api/driver/rides/${freeReq.data.ride.id}/complete`, {
      method: 'POST',
      token: driver1Token
    });
    assert.equal(compFree.status, 200);
    assert.equal(compFree.data.finalFare, 0);
    assert.equal(compFree.data.ride.status, 'paid');

    const driverBalAfter = (await req<{ balance: { available_earnings_ngn: number } }>('/api/driver/earnings', { token: driver1Token })).data.balance.available_earnings_ngn;
    assert.ok(driverBalAfter > driverBalBefore, 'Driver must still earn net payout on a redeemed loyalty free ride');
  });

  await t.test('24. novararide.ng network: new terminals & classes, plates, verify/resume booking, charter & escort', async () => {
    // 1. Network trips are synced with our overlapping fares preserved
    const tripsRes = await req<{ trips: Array<{ id: string; origin_city: string; destination_city: string; destination_terminal: string; vehicle_type: string; fare_ngn: number; total_seats: number; vehicle_plate: string }> }>(
      '/api/mobility/intercity/trips'
    );
    assert.equal(tripsRes.status, 200);
    const byId = new Map(tripsRes.data.trips.map((tr) => [tr.id, tr]));
    assert.equal(byId.get('trip-jos-abj-1')?.fare_ngn, 22000, 'Our Jos → Abuja Sienna fare must stay ₦22,000');
    assert.equal(byId.get('trip-jos-bukuru-shuttle-1')?.fare_ngn, 200, 'Our Jos–Bukuru shuttle fare must stay ₦200');
    assert.ok(tripsRes.data.trips.some((tr) => tr.destination_city === 'Kaduna'), 'Expected interstate departures to Kaduna');
    const bus14 = byId.get('trip-net-jos-abj-bus14');
    assert.equal(bus14?.total_seats, 14);
    assert.equal(bus14?.vehicle_plate, 'MKD-117-NV', 'Per-trip plate numbers must be returned');
    for (const removedId of [
      'trip-net-abj-jos-prestige',
      'trip-net-abj-kad-sienna',
      'trip-net-jos-mkd-bus12',
      'trip-net-abj-lag-prestige',
      'trip-net-jos-ter-buk-406',
      'trip-net-abv-wuse-sienna',
      'trip-net-abv-wuse-gwagon',
      'trip-net-abj-kad-bus12',
      'trip-net-jos-mkd-bus14',
      'trip-net-abj-lag-coaster',
      'trip-net-jos-oa-ray-1',
      'trip-net-jos-oa-ray-406',
      'trip-net-jos-oa-ray-2',
      'trip-net-jos-oa-ray-3',
      'trip-net-jos-uni-oa-1',
      'trip-net-jos-uni-oa-2',
      'trip-net-jos-uni-oa-3',
      'trip-net-abv-wuse-406'
    ]) {
      assert.equal(byId.get(removedId), undefined, `${removedId} was never published on novararide.ng and must not be listed`);
    }
    assert.ok(byId.get('trip-net-abj-uta-mai-shuttle'), 'Abuja Utako → Maitama city shuttle must exist');

    // 2. Seat 14 on the 14-seater can be booked (pay at terminal → reserved, resumable)
    const coachBook = await req<{ booking: { id: string; ticket_code: string; seat_number: number; payment_status: string } }>('/api/mobility/intercity/book', {
      method: 'POST',
      body: { tripId: 'trip-net-jos-abj-bus14', passengerName: 'Test Passenger', passengerPhone: '08125449082', seatNumber: 14, paymentMethod: 'pay_at_terminal' }
    });
    assert.equal(coachBook.status, 201);
    assert.equal(coachBook.data.booking.seat_number, 14);
    assert.equal(coachBook.data.booking.payment_status, 'reserved_terminal');
    const ticket = coachBook.data.booking.ticket_code;

    // 3. Verify booking: correct phone (any format) passes, wrong phone is refused
    const okLookup = await req<{ verified: boolean }>(`/api/mobility/intercity/lookup?ref=${ticket}&phone=${encodeURIComponent('+234 812 544 9082')}`);
    assert.equal(okLookup.status, 200);
    assert.equal(okLookup.data.verified, true);
    const badLookup = await req(`/api/mobility/intercity/lookup?ref=${ticket}&phone=08000000000`);
    assert.equal(badLookup.status, 404);

    // 4. Resume payment requires the passenger phone and re-opens Paystack checkout
    const noPhone = await req(`/api/mobility/intercity/bookings/${coachBook.data.booking.id}/resume-payment`, { method: 'POST', body: {} });
    assert.equal(noPhone.status, 403);
    const resumed = await req<{ authorizationUrl: string; reference: string; amountNgn: number }>(
      `/api/mobility/intercity/bookings/${coachBook.data.booking.id}/resume-payment`,
      { method: 'POST', body: { phone: '08125449082' } }
    );
    assert.equal(resumed.status, 200);
    assert.equal(resumed.data.amountNgn, 13000);
    assert.ok(resumed.data.authorizationUrl.length > 0);
    const paid = await req<{ verified: boolean; booking: { payment_status: string } }>('/api/mobility/intercity/verify-payment', {
      method: 'POST',
      body: { reference: resumed.data.reference }
    });
    assert.equal(paid.status, 200);
    assert.equal(paid.data.booking.payment_status, 'paid');
    const again = await req(`/api/mobility/intercity/bookings/${coachBook.data.booking.id}/resume-payment`, { method: 'POST', body: { phone: '08125449082' } });
    assert.equal(again.status, 409, 'A paid booking cannot be resumed');

    // 5. Charter & Escort request stores contact, service type, time, return date and escort flag
    const charter = await req<{ charter: { service_type: string; armed_escort: number; contact_phone: string; return_date: string; departure_time: string } }>('/api/mobility/charter/request', {
      method: 'POST',
      body: {
        city: 'Abuja',
        vehicleType: 'VIP G-Wagon & Executive SUV',
        pickupAddress: 'Transcorp Hilton, Maitama',
        destinationAddress: 'Jos Old Airport',
        tripDate: '2026-12-20',
        departureTime: '08:30',
        returnDate: '2026-12-22',
        passengers: 3,
        contactName: 'Engr. Kabir Sani',
        contactPhone: '08031234567',
        contactEmail: 'kabir@example.com',
        serviceType: 'armed_escort'
      }
    });
    assert.equal(charter.status, 201);
    assert.equal(charter.data.charter.service_type, 'armed_escort');
    assert.equal(charter.data.charter.armed_escort, 1);
    assert.equal(charter.data.charter.contact_phone, '08031234567');
    assert.equal(charter.data.charter.return_date, '2026-12-22');
    assert.equal(charter.data.charter.departure_time, '08:30');
  });
});
