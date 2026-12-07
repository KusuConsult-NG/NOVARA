import { v4 as uuid } from 'uuid';
import { getDb } from '../../db/database.js';

export interface CommissionBreakdown {
  ruleId: string | null;
  ruleName: string;
  platformCommission: number;
  fleetEarnings: number;
  driverEarnings: number;
}

/**
 * Evaluates configurable commission rules (Section 51).
 * Precedence: driver-specific -> fleet partner -> city+category -> city -> category -> global default.
 */
export function computeCommission(params: {
  grossFare: number;
  city: string;
  categoryCode: string;
  driverUserId: string;
  fleetPartnerId?: string | null;
}): CommissionBreakdown {
  const db = getDb();
  const rules = db
    .prepare('SELECT * FROM commission_rules WHERE active = 1 ORDER BY priority ASC, created_at ASC')
    .all() as Array<{
      id: string;
      name: string;
      commission_type: string;
      rate_value: number;
      city: string | null;
      category_code: string | null;
      driver_user_id: string | null;
      fleet_partner_id: string | null;
      fleet_share_pct: number | null;
    }>;

  const matched =
    rules.find((r) => r.driver_user_id === params.driverUserId) ||
    rules.find((r) => params.fleetPartnerId && r.fleet_partner_id === params.fleetPartnerId) ||
    rules.find((r) => r.city === params.city && r.category_code === params.categoryCode && !r.driver_user_id) ||
    rules.find((r) => r.city === params.city && !r.category_code && !r.driver_user_id) ||
    rules.find((r) => !r.city && r.category_code === params.categoryCode && !r.driver_user_id) ||
    rules.find((r) => !r.city && !r.category_code && !r.driver_user_id && !r.fleet_partner_id);

  if (!matched) {
    // Fallback if admin deleted all rules: 0% commission until configured
    return {
      ruleId: null,
      ruleName: 'Unconfigured (0%)',
      platformCommission: 0,
      fleetEarnings: 0,
      driverEarnings: params.grossFare
    };
  }

  const platformCommission =
    matched.commission_type === 'fixed'
      ? Math.min(params.grossFare, Math.round(matched.rate_value))
      : Math.round((params.grossFare * matched.rate_value) / 100);

  const postPlatform = Math.max(0, params.grossFare - platformCommission);
  const fleetSharePct = params.fleetPartnerId ? matched.fleet_share_pct || 20 : 0;
  const fleetEarnings = params.fleetPartnerId ? Math.round((postPlatform * fleetSharePct) / 100) : 0;
  const driverEarnings = Math.max(0, postPlatform - fleetEarnings);

  return {
    ruleId: matched.id,
    ruleName: matched.name,
    platformCommission,
    fleetEarnings,
    driverEarnings
  };
}

/**
 * Idempotent financial settlement for a completed ride (Section 50, 51, 52, 66).
 * Duplicate payment events with the same rideId/paymentEventId will NOT create duplicate earnings.
 */
export function settleRidePayment(params: {
  rideId: string;
  paymentEventId: string;
  paymentMethod: string;
  amountNgn: number;
}): {
  alreadySettled: boolean;
  platformCommission: number;
  driverEarnings: number;
  fleetEarnings: number;
  loyaltyRewardEarned?: boolean;
} {
  const db = getDb();
  const baseKey = `ride:${params.rideId}:settlement`;

  // Check if ride was already settled (guarantees idempotency even across different event IDs)
  const existing = db
    .prepare('SELECT id FROM financial_ledger WHERE idempotency_key = ?')
    .get(`${baseKey}:customer_fare`);

  const ride = db.prepare('SELECT * FROM rides WHERE id = ?').get(params.rideId) as
    | {
        id: string;
        city: string;
        category_code: string;
        customer_user_id: string;
        driver_user_id: string | null;
        fleet_partner_id: string | null;
        final_fare_ngn: number | null;
        estimated_fare_ngn: number;
        platform_commission_ngn: number | null;
        driver_earnings_ngn: number | null;
        fleet_earnings_ngn: number | null;
        is_free_loyalty_ride: number;
        metadata_json: string | null;
      }
    | undefined;

  if (!ride) {
    throw new Error('Ride not found for settlement');
  }
  if (!ride.driver_user_id) {
    throw new Error('Cannot settle ride without an assigned driver');
  }

  if (existing) {
    return {
      alreadySettled: true,
      platformCommission: ride.platform_commission_ngn || 0,
      driverEarnings: ride.driver_earnings_ngn || 0,
      fleetEarnings: ride.fleet_earnings_ngn || 0
    };
  }

  const isFreeLoyalty = ride.is_free_loyalty_ride === 1;
  let originalEst = 0;
  if (isFreeLoyalty && ride.metadata_json) {
    try {
      originalEst = Number((JSON.parse(ride.metadata_json) as { originalEstimatedFare?: number }).originalEstimatedFare || 0);
    } catch {
      originalEst = 0;
    }
  }

  const fare = isFreeLoyalty ? 0 : (params.amountNgn ?? ride.final_fare_ngn ?? ride.estimated_fare_ngn);
  const commissionBasis = isFreeLoyalty ? (originalEst || 1500) : fare;
  const rawSplit = computeCommission({
    grossFare: commissionBasis,
    city: ride.city,
    categoryCode: ride.category_code,
    driverUserId: ride.driver_user_id,
    fleetPartnerId: ride.fleet_partner_id
  });
  const split = isFreeLoyalty
    ? { ...rawSplit, platformCommission: 0 }
    : rawSplit;

  db.exec('BEGIN IMMEDIATE');
  try {
    // Re-check inside lock
    const lockedExisting = db
      .prepare('SELECT id FROM financial_ledger WHERE idempotency_key = ?')
      .get(`${baseKey}:customer_fare`);
    if (lockedExisting) {
      db.exec('ROLLBACK');
      return {
        alreadySettled: true,
        platformCommission: ride.platform_commission_ngn || 0,
        driverEarnings: ride.driver_earnings_ngn || 0,
        fleetEarnings: ride.fleet_earnings_ngn || 0
      };
    }

    const insertLedger = db.prepare(
      `INSERT INTO financial_ledger
       (id, idempotency_key, ride_id, user_id, entry_type, payment_method, amount_ngn, direction, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    // 1. Customer fare entry (₦0 when redeeming a 10-for-1 Free Loyalty Ride)
    insertLedger.run(
      uuid(),
      `${baseKey}:customer_fare`,
      ride.id,
      ride.customer_user_id,
      'customer_fare',
      isFreeLoyalty ? 'promo_credits' : params.paymentMethod,
      fare,
      'debit',
      isFreeLoyalty
        ? `Novara Rewards Free Ride redeemed (10-for-1 loyalty benefit)`
        : `Ride fare (${params.paymentMethod}) [event:${params.paymentEventId}]`
    );

    if (isFreeLoyalty) {
      insertLedger.run(
        uuid(),
        `${baseKey}:loyalty_discount`,
        ride.id,
        ride.customer_user_id,
        'discount',
        'promo_credits',
        commissionBasis,
        'debit',
        `Novara-sponsored 10-for-1 Free Ride subsidy`
      );
    }

    // 2. Platform commission entry
    insertLedger.run(
      uuid(),
      `${baseKey}:platform_commission`,
      ride.id,
      null,
      'platform_commission',
      params.paymentMethod,
      split.platformCommission,
      'credit',
      `Platform commission (${split.ruleName})`
    );

    // 3. Driver earnings entry
    insertLedger.run(
      uuid(),
      `${baseKey}:driver_earnings`,
      ride.id,
      ride.driver_user_id,
      'driver_earnings',
      params.paymentMethod,
      split.driverEarnings,
      'credit',
      `Driver net earnings for ride ${ride.id}`
    );

    // 4. Fleet partner earnings if applicable
    if (ride.fleet_partner_id && split.fleetEarnings > 0) {
      const fp = db.prepare('SELECT owner_user_id FROM fleet_partners WHERE id = ?').get(ride.fleet_partner_id) as
        | { owner_user_id: string }
        | undefined;
      insertLedger.run(
        uuid(),
        `${baseKey}:fleet_earnings`,
        ride.id,
        fp?.owner_user_id || null,
        'fleet_earnings',
        params.paymentMethod,
        split.fleetEarnings,
        'credit',
        `Fleet partner share for ride ${ride.id}`
      );
    }

    // Ensure driver_balances row exists
    db.prepare('INSERT OR IGNORE INTO driver_balances (driver_user_id) VALUES (?)').run(ride.driver_user_id);

    if (!isFreeLoyalty && params.paymentMethod === 'cash') {
      // Cash ride: driver collected full cash fare, owes Novara the platform commission (Section 52)
      insertLedger.run(
        uuid(),
        `${baseKey}:cash_collection`,
        ride.id,
        ride.driver_user_id,
        'cash_collection',
        'cash',
        fare,
        'credit',
        `Cash collected by driver`
      );
      insertLedger.run(
        uuid(),
        `${baseKey}:commission_obligation`,
        ride.id,
        ride.driver_user_id,
        'commission_obligation',
        'cash',
        split.platformCommission,
        'debit',
        `Commission owed to Novara from cash ride`
      );

      db.prepare(
        `UPDATE driver_balances
         SET total_earnings_ngn = total_earnings_ngn + ?,
             cash_collections_ngn = cash_collections_ngn + ?,
             platform_commissions_ngn = platform_commissions_ngn + ?,
             outstanding_commission_ngn = outstanding_commission_ngn + ?,
             updated_at = datetime('now')
         WHERE driver_user_id = ?`
      ).run(split.driverEarnings, fare, split.platformCommission, split.platformCommission, ride.driver_user_id);
    } else {
      // Online payment: credit available_earnings_ngn for payout
      db.prepare(
        `UPDATE driver_balances
         SET total_earnings_ngn = total_earnings_ngn + ?,
             available_earnings_ngn = available_earnings_ngn + ?,
             platform_commissions_ngn = platform_commissions_ngn + ?,
             updated_at = datetime('now')
         WHERE driver_user_id = ?`
      ).run(split.driverEarnings, split.driverEarnings, split.platformCommission, ride.driver_user_id);
    }

    db.prepare(
      `UPDATE rides
       SET payment_status = 'paid',
           status = 'paid',
           final_fare_ngn = ?,
           platform_commission_ngn = ?,
           driver_earnings_ngn = ?,
           fleet_earnings_ngn = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(fare, split.platformCommission, split.driverEarnings, split.fleetEarnings, ride.id);

    // 5. Loyalty accrual: Registered riders (is_guest = 0) earn +1 stamp per paid ride; every 10th ride grants +1 Free Ride!
    let loyaltyRewardEarned = false;
    if (!isFreeLoyalty) {
      const cust = db
        .prepare('SELECT is_guest, completed_paid_rides FROM users WHERE id = ?')
        .get(ride.customer_user_id) as { is_guest: number; completed_paid_rides: number } | undefined;
      if (cust && cust.is_guest === 0) {
        const nextCount = cust.completed_paid_rides + 1;
        const freeCreditDelta = nextCount % 10 === 0 ? 1 : 0;
        loyaltyRewardEarned = freeCreditDelta > 0;
        db.prepare(
          `UPDATE users
           SET completed_paid_rides = ?,
               free_ride_credits = free_ride_credits + ?,
               updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextCount, freeCreditDelta, ride.customer_user_id);
      }
    }

    db.prepare(
      `INSERT INTO ride_status_events (id, ride_id, from_status, to_status, actor_user_id, note)
       VALUES (?, ?, 'payment_pending', 'paid', ?, ?)`
    ).run(
      uuid(),
      ride.id,
      ride.customer_user_id,
      isFreeLoyalty ? 'Settled via Novara Rewards Free Ride credit' : `Payment verified via ${params.paymentMethod}`
    );

    db.exec('COMMIT');

    return {
      alreadySettled: false,
      platformCommission: split.platformCommission,
      driverEarnings: split.driverEarnings,
      fleetEarnings: split.fleetEarnings,
      loyaltyRewardEarned
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function requestDriverPayout(params: {
  driverUserId: string;
  amountNgn: number;
  minThresholdNgn?: number;
}) {
  const db = getDb();
  const minThreshold = params.minThresholdNgn ?? 1000;
  if (params.amountNgn < minThreshold) {
    throw new Error(`Minimum payout threshold is ₦${minThreshold}`);
  }

  const profile = db
    .prepare('SELECT bank_name, bank_account_number, bank_account_name FROM driver_profiles WHERE user_id = ?')
    .get(params.driverUserId) as
    | { bank_name: string | null; bank_account_number: string | null; bank_account_name: string | null }
    | undefined;
  if (!profile?.bank_account_number || !profile.bank_name) {
    throw new Error('Verified bank account details are required before requesting a payout');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const balance = db
      .prepare('SELECT available_earnings_ngn FROM driver_balances WHERE driver_user_id = ?')
      .get(params.driverUserId) as { available_earnings_ngn: number } | undefined;

    if (!balance || balance.available_earnings_ngn < params.amountNgn) {
      throw new Error('Insufficient available earnings for this payout');
    }

    const payoutId = uuid();
    const providerRef = `NV-PAY-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;

    db.prepare(
      `UPDATE driver_balances
       SET available_earnings_ngn = available_earnings_ngn - ?,
           pending_settlements_ngn = pending_settlements_ngn + ?,
           updated_at = datetime('now')
       WHERE driver_user_id = ?`
    ).run(params.amountNgn, params.amountNgn, params.driverUserId);

    db.prepare(
      `INSERT INTO payouts (id, recipient_user_id, amount_ngn, bank_name, bank_account_number, bank_account_name, status, provider_reference)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`
    ).run(
      payoutId,
      params.driverUserId,
      params.amountNgn,
      profile.bank_name,
      profile.bank_account_number,
      profile.bank_account_name || 'Verified Account',
      providerRef
    );

    db.prepare(
      `INSERT INTO financial_ledger (id, idempotency_key, payout_id, user_id, entry_type, amount_ngn, direction, description)
       VALUES (?, ?, ?, ?, 'payout', ?, 'debit', ?)`
    ).run(uuid(), `payout:${payoutId}:request`, payoutId, params.driverUserId, params.amountNgn, `Payout requested (${providerRef})`);

    db.exec('COMMIT');
    return db.prepare('SELECT * FROM payouts WHERE id = ?').get(payoutId);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function processPayoutAction(params: {
  payoutId: string;
  action: 'approve_and_pay' | 'fail' | 'reconcile';
  failureReason?: string;
}) {
  const db = getDb();
  const payout = db.prepare('SELECT * FROM payouts WHERE id = ?').get(params.payoutId) as
    | { id: string; recipient_user_id: string; amount_ngn: number; status: string; provider_reference: string }
    | undefined;
  if (!payout) throw new Error('Payout not found');

  db.exec('BEGIN IMMEDIATE');
  try {
    if (params.action === 'approve_and_pay') {
      if (!['pending', 'failed'].includes(payout.status)) {
        throw new Error(`Cannot pay payout in status ${payout.status}`);
      }
      if (payout.status === 'pending') {
        db.prepare(
          `UPDATE driver_balances
           SET pending_settlements_ngn = MAX(0, pending_settlements_ngn - ?),
               updated_at = datetime('now')
           WHERE driver_user_id = ?`
        ).run(payout.amount_ngn, payout.recipient_user_id);
      }
      db.prepare(`UPDATE payouts SET status = 'paid', processed_at = datetime('now') WHERE id = ?`).run(payout.id);
    } else if (params.action === 'fail') {
      // Failed payout recovery: return funds to driver available earnings
      db.prepare(
        `UPDATE driver_balances
         SET pending_settlements_ngn = MAX(0, pending_settlements_ngn - ?),
             available_earnings_ngn = available_earnings_ngn + ?,
             updated_at = datetime('now')
         WHERE driver_user_id = ?`
      ).run(payout.amount_ngn, payout.amount_ngn, payout.recipient_user_id);
      db.prepare(
        `UPDATE payouts SET status = 'failed', failure_reason = ?, processed_at = datetime('now') WHERE id = ?`
      ).run(params.failureReason || 'Bank transfer failed', payout.id);
    } else if (params.action === 'reconcile') {
      if (payout.status !== 'paid') {
        throw new Error('Only paid payouts can be reconciled');
      }
      db.prepare(`UPDATE payouts SET reconciled = 1 WHERE id = ?`).run(payout.id);
    }
    db.exec('COMMIT');
    return db.prepare('SELECT * FROM payouts WHERE id = ?').get(payout.id);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
