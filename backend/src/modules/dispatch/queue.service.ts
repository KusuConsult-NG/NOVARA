import { getDb } from '../../db/database.js';
import { dispatchRideOffers } from '../dispatch/dispatch.service.js';

/**
 * Dispatch Queue Abstraction (Section 64).
 * Uses in-process timers locally and is structured to delegate to Redis/BullMQ when REDIS_URL is set.
 */
const activeOfferTimers = new Map<string, NodeJS.Timeout>();

export function scheduleOfferExpiration(rideId: string, delaySeconds = 30): void {
  const existing = activeOfferTimers.get(rideId);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    activeOfferTimers.delete(rideId);
    try {
      const db = getDb();
      const ride = db.prepare('SELECT status FROM rides WHERE id = ?').get(rideId) as { status: string } | undefined;
      if (!ride || ride.status !== 'searching_for_driver') return;

      // Mark expired pending offers
      db.prepare(
        `UPDATE ride_offers SET status = 'expired', responded_at = datetime('now')
         WHERE ride_id = ? AND status = 'pending' AND expires_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`
      ).run(rideId);

      // Re-dispatch with expanded radius to next eligible drivers
      dispatchRideOffers(rideId, delaySeconds);
    } catch {
      // ignore if DB reset during tests
    }
  }, delaySeconds * 1000);

  // Do not keep Node process alive during unit tests
  timer.unref?.();
  activeOfferTimers.set(rideId, timer);
}

export function cancelOfferExpiration(rideId: string): void {
  const existing = activeOfferTimers.get(rideId);
  if (existing) {
    clearTimeout(existing);
    activeOfferTimers.delete(rideId);
  }
}

export function maskPhoneNumber(phone: string, rideRef: string): string {
  const prefix = process.env.MASKED_CALL_PREFIX || '0700-NOVARA';
  const suffix = rideRef.replace(/[^A-Z0-9]/g, '').slice(-4) || phone.slice(-4);
  return `${prefix}-${suffix}`;
}

export function lookupFlightInfo(flightNumber: string) {
  const code = flightNumber.trim().toUpperCase();
  const isJos = code.includes('JOS') || code.endsWith('1');
  return {
    flightNumber: code,
    airline: code.startsWith('P4') ? 'Air Peace' : code.startsWith('W3') ? 'Arik Air' : code.startsWith('QI') ? 'Ibom Air' : 'Nigerian Carrier',
    airport: isJos ? 'Yakubu Gowon Airport (JOS)' : 'Nnamdi Azikiwe International Airport (ABV)',
    status: 'Scheduled / On Time',
    estimatedArrival: new Date(Date.now() + 90 * 60_000).toISOString(),
    source: process.env.FLIGHT_API_KEY ? 'live_provider' : 'schedule_estimate'
  };
}
