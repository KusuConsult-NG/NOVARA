import { Router } from 'express';
import { requireAuth } from '../modules/auth/auth.js';
import { initializeCheckout, resolveBankAccount, verifyPaystackSignature } from '../modules/payments/gateway.service.js';
import { settleRidePayment } from '../modules/payments/ledger.service.js';
import { getDb } from '../db/database.js';

export function createPaymentsRouter(): Router {
  const router = Router();

  router.post('/initialize', requireAuth, async (req, res) => {
    const { rideId, amountNgn } = req.body || {};
    if (!rideId || !amountNgn) {
      res.status(400).json({ error: 'rideId and amountNgn are required' });
      return;
    }
    try {
      const ref = `NV-CHK-${rideId.slice(0, 8)}-${Date.now()}`;
      const checkout = await initializeCheckout({
        email: req.user!.email,
        amountNgn: Number(amountNgn),
        reference: ref,
        metadata: { rideId, userId: req.user!.id }
      });
      res.json({ checkout });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  router.post('/resolve-account', requireAuth, async (req, res) => {
    const { accountNumber, bankCode = '058' } = req.body || {};
    try {
      const resolved = await resolveBankAccount({ accountNumber: String(accountNumber || ''), bankCode: String(bankCode) });
      res.json({ account: resolved });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // HMAC-SHA512 verified Paystack webhook (idempotent settlement)
  router.post('/webhook/paystack', (req, res) => {
    const rawBody = JSON.stringify(req.body);
    const sig = req.header('x-paystack-signature');
    if (!verifyPaystackSignature(rawBody, sig)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature' });
      return;
    }

    const event = req.body as {
      event?: string;
      data?: { reference?: string; amount?: number; metadata?: { rideId?: string; intercityBookingId?: string }; channel?: string };
    };

    if (event.event === 'charge.success' && event.data?.metadata?.intercityBookingId) {
      getDb()
        .prepare("UPDATE intercity_bookings SET payment_status = 'paid' WHERE id = ? OR payment_reference = ?")
        .run(event.data.metadata.intercityBookingId, event.data.reference || '');
      res.json({ received: true, intercityBookingId: event.data.metadata.intercityBookingId });
      return;
    }

    if (event.event === 'charge.success' && event.data?.metadata?.rideId) {
      const rideId = event.data.metadata.rideId;
      const ride = getDb().prepare('SELECT id, final_fare_ngn, estimated_fare_ngn FROM rides WHERE id = ?').get(rideId) as
        | { id: string; final_fare_ngn: number | null; estimated_fare_ngn: number }
        | undefined;
      if (ride) {
        const amountNgn = event.data.amount ? Math.round(event.data.amount / 100) : ride.final_fare_ngn || ride.estimated_fare_ngn;
        const settlement = settleRidePayment({
          rideId: ride.id,
          paymentEventId: event.data.reference || `paystack-${Date.now()}`,
          paymentMethod: event.data.channel === 'bank_transfer' ? 'bank_transfer' : 'debit_card',
          amountNgn
        });
        res.json({ received: true, settlement });
        return;
      }
    }

    res.json({ received: true });
  });

  return router;
}
