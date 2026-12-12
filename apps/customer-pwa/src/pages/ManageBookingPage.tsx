import React, { useEffect, useState } from 'react';
import { Search, ShieldCheck, RefreshCw, XCircle, CheckCircle2, CreditCard } from 'lucide-react';
import { api } from '../api';
import { ETicketCard, TicketBooking } from '../components/ETicketCard';
import { formatLabel } from '../format';

interface LookupResponse {
  verified: boolean;
  booking: TicketBooking & { refund_status?: string; refund_amount_ngn?: number };
  availableSeatNumbers: number[];
  policies: {
    rescheduleFeeNgn: number;
    cancelRefundPct: number;
    estimatedRefundNgn: number;
  };
}

export const ManageBookingPage: React.FC = () => {
  const [refCode, setRefCode] = useState('');
  const [phone, setPhone] = useState('');
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [newSeat, setNewSeat] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [paying, setPaying] = useState(false);
  const [sandboxRef, setSandboxRef] = useState<{ reference: string; amountNgn: number } | null>(null);

  const lookup = async (targetRef = refCode) => {
    const clean = targetRef.trim().toUpperCase();
    if (!clean) {
      setErr('Enter your ticket code (e.g. NVT-123456) or itinerary ID.');
      return;
    }
    setErr('');
    setMsg('');
    setLoading(true);
    try {
      const res = await api<LookupResponse>(`/api/mobility/intercity/lookup?ref=${encodeURIComponent(clean)}&phone=${encodeURIComponent(phone)}`);
      setResult(res);
      if (res.availableSeatNumbers.length > 0) {
        setNewSeat(res.availableSeatNumbers[0]);
      }
    } catch (e) {
      setResult(null);
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('ref');
    if (q) {
      setRefCode(q);
      lookup(q);
    }
  }, []);

  const changeSeat = async () => {
    if (!result) return;
    setErr('');
    setMsg('');
    try {
      await api(`/api/mobility/intercity/bookings/${result.booking.id}/change-seat`, {
        method: 'POST',
        body: JSON.stringify({ seatNumber: newSeat })
      });
      setMsg(`Seat updated to Seat #${newSeat}!`);
      await lookup(result.booking.ticket_code);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const resumePayment = async () => {
    if (!result) return;
    setErr('');
    setMsg('');
    setPaying(true);
    try {
      const res = await api<{ authorizationUrl: string | null; reference: string; mode: string; amountNgn: number }>(
        `/api/mobility/intercity/bookings/${result.booking.id}/resume-payment`,
        {
          method: 'POST',
          body: JSON.stringify({ phone: phone || undefined, callbackUrl: `${window.location.origin}/intercity` })
        }
      );
      if (res.mode === 'live' && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }
      setSandboxRef({ reference: res.reference, amountNgn: res.amountNgn });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPaying(false);
    }
  };

  const confirmSandboxPayment = async () => {
    if (!sandboxRef || !result) return;
    setErr('');
    try {
      await api('/api/mobility/intercity/verify-payment', {
        method: 'POST',
        body: JSON.stringify({ reference: sandboxRef.reference })
      });
      setSandboxRef(null);
      setMsg('Payment confirmed. Your ticket is now fully paid.');
      await lookup(result.booking.ticket_code);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const cancelBooking = async () => {
    if (!result) return;
    setErr('');
    setMsg('');
    try {
      const res = await api<{ refundAmountNgn: number; refundStatus: string }>(`/api/mobility/intercity/bookings/${result.booking.id}/cancel`, {
        method: 'POST'
      });
      setMsg(`Booking cancelled. Refund of ₦${res.refundAmountNgn.toLocaleString()} is now ${formatLabel(res.refundStatus)} in the Refund Tracker.`);
      await lookup(result.booking.ticket_code);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.2rem' }}>
      <form
        className="nv-band-card nv-reveal-in"
        style={{ maxWidth: 560, width: '100%', margin: '0 auto' }}
        onSubmit={(e) => {
          e.preventDefault();
          lookup();
        }}
      >
        <div className="nv-band-card-head">
          <span className="nv-band-eyebrow">Ticket lookup</span>
          <h1 className="nv-band-title">Verify or Resume Booking</h1>
          <p className="nv-band-text">
            Enter your booking reference and the phone number you booked with to view your QR boarding pass, finish an unpaid booking, change seat, cancel, or track a refund — no password needed.
          </p>
        </div>
        <div className="nv-band-card-body">
          <span className="nv-badge nv-badge-green" style={{ justifySelf: 'start' }}>
            <ShieldCheck size={14} /> Public Ticket Verifier
          </span>

          {err && <div className="nv-banner nv-banner-error" style={{ margin: 0 }}>{err}</div>}
          {msg && <div className="nv-banner nv-banner-ok" style={{ margin: 0 }}>{msg}</div>}

          <div>
            <label className="nv-label" htmlFor="nv-lookup-ref">BOOKING REF / TICKET CODE</label>
            <input
              id="nv-lookup-ref"
              className="nv-input nv-mono"
              placeholder="e.g. NVT-765871 or ITIN-..."
              value={refCode}
              onChange={(e) => setRefCode(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div>
            <label className="nv-label" htmlFor="nv-lookup-phone">PHONE NUMBER USED TO BOOK</label>
            <input
              id="nv-lookup-phone"
              className="nv-input"
              placeholder="e.g. 08031234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
            />
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ width: '100%', justifyContent: 'center', minHeight: 48 }} disabled={loading}>
            <Search size={16} /> {loading ? 'Looking up...' : 'Find & Verify Ticket'}
          </button>
        </div>
      </form>

      {result && (
        <>
          <div className="nv-card" style={{ display: 'grid', gap: '0.95rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={20} color="#B45309" />
                <strong style={{ color: '#1C1917' }}>Genuine Novara Ticket Verified</strong>
              </div>
              <span className={`nv-badge ${result.booking.payment_status === 'cancelled' ? 'nv-badge-red' : 'nv-badge-green'}`}>
                {formatLabel(result.booking.payment_status || 'confirmed')}
              </span>
            </div>

            {(result.booking.payment_status === 'pending_payment' || result.booking.payment_status === 'reserved_terminal') && (
              <div style={{ background: '#FDF1E6', border: '1px solid rgba(200,109,31,0.35)', borderRadius: 12, padding: '0.9rem', display: 'grid', gap: '0.55rem' }}>
                <strong style={{ fontSize: '0.9rem', color: '#9A4D12' }}>
                  {result.booking.payment_status === 'reserved_terminal' ? 'Seat reserved — not yet paid' : 'Payment not completed'}
                </strong>
                <div style={{ fontSize: '0.82rem', color: '#3F3A35' }}>
                  Pay online now to secure your seat{result.booking.fare_ngn ? <> (₦{Number(result.booking.fare_ngn).toLocaleString()} per seat)</> : null}. Unpaid reservations can be released before departure.
                </div>
                {!phone.trim() && (
                  <div style={{ fontSize: '0.78rem', color: '#6C635B' }}>Enter the phone number you booked with above to continue.</div>
                )}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="nv-btn nv-btn-primary" disabled={paying || !phone.trim()} onClick={resumePayment}>
                    <CreditCard size={15} /> {paying ? 'Starting checkout...' : 'Complete Payment'}
                  </button>
                  {sandboxRef && (
                    <button type="button" className="nv-btn nv-btn-outline" onClick={confirmSandboxPayment}>
                      Confirm test payment · ₦{sandboxRef.amountNgn.toLocaleString()}
                    </button>
                  )}
                </div>
              </div>
            )}

            {result.booking.payment_status !== 'cancelled' ? (
              <div className="nv-grid-2" style={{ gap: '0.9rem' }}>
                <div style={{ background: '#FAF7F2', borderRadius: 12, padding: '0.9rem', display: 'grid', gap: '0.55rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#1C1917' }}>Change Seat (Free)</strong>
                  {result.availableSeatNumbers.length > 0 ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <select className="nv-select" value={newSeat} onChange={(e) => setNewSeat(Number(e.target.value))}>
                        {result.availableSeatNumbers.map((s) => (
                          <option key={s} value={s}>Seat #{s}</option>
                        ))}
                      </select>
                      <button type="button" className="nv-btn nv-btn-navy" onClick={changeSeat}>
                        <RefreshCw size={14} /> Move Seat
                      </button>
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.8rem', color: '#6B6258' }}>No other open seats on this departure.</div>
                  )}
                </div>

                <div style={{ background: '#FEF3C7', border: '1px solid #F9DC9E', borderRadius: 12, padding: '0.9rem', display: 'grid', gap: '0.55rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#9A5B06' }}>Cancel & Refund Policy</strong>
                  <div style={{ fontSize: '0.8rem', color: '#292524' }}>
                    Cancelling now refunds <strong>{result.policies.cancelRefundPct}% (₦{result.policies.estimatedRefundNgn.toLocaleString()})</strong> automatically to your card or Novara Wallet.
                  </div>
                  <button type="button" className="nv-btn nv-btn-danger" style={{ justifySelf: 'start' }} onClick={cancelBooking}>
                    <XCircle size={15} /> Cancel Trip & Request Refund
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 12, padding: '0.95rem', display: 'grid', gap: '0.5rem' }}>
                <strong style={{ color: '#92400E' }}>Refund Tracker · ₦{Number(result.booking.refund_amount_ngn || 0).toLocaleString()}</strong>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.82rem', fontWeight: 700 }}>
                  <span style={{ color: '#B45309' }}>✔ Requested</span>
                  <span>→</span>
                  <span style={{ color: '#B45309' }}>✔ Approved (Auto-matched)</span>
                  <span>→</span>
                  <span style={{ color: result.booking.refund_status === 'paid' ? '#B45309' : '#9A5B06' }}>
                    {result.booking.refund_status === 'paid' ? '✔ Paid' : '● Processing to Card / Wallet (< 48 hrs)'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <ETicketCard booking={result.booking} />
        </>
      )}
    </div>
  );
};
