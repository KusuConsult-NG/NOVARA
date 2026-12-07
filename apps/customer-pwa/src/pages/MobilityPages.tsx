import React, { useEffect, useState } from 'react';
import { Bus, Plane, Package, Briefcase, QrCode, CheckCircle2, Clock, ShieldCheck, MapPin } from 'lucide-react';
import { api } from '../api';
import { formatDateTime, formatLabel } from '../format';
import { NovaraMap } from '../components/NovaraMap';

interface IntercityTrip {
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
  booked_seats?: number[];
  available_seat_numbers?: number[];
  status: string;
}

function getSeatPositionLabel(seatNum: number, totalSeats: number): { short: string; detail: string } {
  // Peugeot 406: 3 passenger seats + Driver = 4
  if (totalSeats === 3) {
    switch (seatNum) {
      case 1:
        return { short: 'Front', detail: 'Front Co-Pilot · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 3:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  // Toyota Sienna: 5 passenger seats + Driver = 6
  if (totalSeats === 5) {
    switch (seatNum) {
      case 1:
        return { short: 'Front', detail: 'Front Co-Pilot · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Middle Row · Left Window' };
      case 3:
        return { short: 'Window', detail: 'Middle Row · Right Window' };
      case 4:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 5:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  // 12-Seater Bus: 12 passenger seats + Driver = 13 (Front 2 + Row2 3 + Row3 3 + Rear 4)
  if (totalSeats === 12) {
    if (seatNum === 1) return { short: 'Front', detail: 'Front Row · Center-Right' };
    if (seatNum === 2) return { short: 'Window', detail: 'Front Row · Right Window' };
    if (seatNum >= 3 && seatNum <= 5) {
      return {
        short: seatNum === 4 ? 'Middle' : 'Window',
        detail: `Row 2 · ${seatNum === 3 ? 'Left Window' : seatNum === 4 ? 'Center' : 'Right Window'}`
      };
    }
    if (seatNum >= 6 && seatNum <= 8) {
      return {
        short: seatNum === 7 ? 'Middle' : 'Window',
        detail: `Row 3 · ${seatNum === 6 ? 'Left Window' : seatNum === 7 ? 'Center' : 'Right Window'}`
      };
    }
    return {
      short: seatNum === 9 || seatNum === 12 ? 'Window' : 'Bench',
      detail: `Rear Row · Seat ${seatNum}`
    };
  }
  if (seatNum === 1) return { short: 'Front', detail: 'Front Row · Co-Pilot' };
  return { short: `Seat ${seatNum}`, detail: `Passenger Seat #${seatNum}` };
}

type CabinCell = { kind: 'driver' } | { kind: 'gap'; label: string } | { kind: 'seat'; seatNum: number };
interface CabinRow {
  label: string;
  cols: number;
  cells: CabinCell[];
}

function buildCabinRows(totalSeats: number): CabinRow[] {
  // Peugeot 406 (3 passengers + driver = 4)
  if (totalSeats === 3) {
    return [
      { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] },
      { label: 'Rear Cabin', cols: 3, cells: [{ kind: 'seat', seatNum: 2 }, { kind: 'gap', label: 'Armrest' }, { kind: 'seat', seatNum: 3 }] }
    ];
  }
  // Toyota Sienna (5 passengers + driver = 6)
  if (totalSeats === 5) {
    return [
      { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] },
      { label: 'Middle Row', cols: 3, cells: [{ kind: 'seat', seatNum: 2 }, { kind: 'gap', label: 'Aisle' }, { kind: 'seat', seatNum: 3 }] },
      { label: 'Rear Row', cols: 3, cells: [{ kind: 'seat', seatNum: 4 }, { kind: 'gap', label: 'Aisle' }, { kind: 'seat', seatNum: 5 }] }
    ];
  }
  // 12-Seater Bus (12 passengers + driver = 13)
  if (totalSeats === 12) {
    return [
      { label: 'Front Row', cols: 3, cells: [{ kind: 'driver' }, { kind: 'seat', seatNum: 1 }, { kind: 'seat', seatNum: 2 }] },
      { label: 'Row 2', cols: 3, cells: [{ kind: 'seat', seatNum: 3 }, { kind: 'seat', seatNum: 4 }, { kind: 'seat', seatNum: 5 }] },
      { label: 'Row 3', cols: 3, cells: [{ kind: 'seat', seatNum: 6 }, { kind: 'seat', seatNum: 7 }, { kind: 'seat', seatNum: 8 }] },
      {
        label: 'Rear Bench',
        cols: 4,
        cells: [
          { kind: 'seat', seatNum: 9 },
          { kind: 'seat', seatNum: 10 },
          { kind: 'seat', seatNum: 11 },
          { kind: 'seat', seatNum: 12 }
        ]
      }
    ];
  }
  // Fallback for any other custom vehicle capacity
  const rows: CabinRow[] = [
    { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] }
  ];
  let rowIdx = 2;
  for (let s = 2; s <= totalSeats; s += 3) {
    const cells: CabinCell[] = [];
    for (let k = s; k < s + 3 && k <= totalSeats; k += 1) {
      cells.push({ kind: 'seat', seatNum: k });
    }
    rows.push({ label: `Row ${rowIdx}`, cols: 3, cells });
    rowIdx += 1;
  }
  return rows;
}

export const IntercityPage: React.FC = () => {
  const [trips, setTrips] = useState<IntercityTrip[]>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [passengerName, setPassengerName] = useState('Chinedu Okafor');
  const [passengerEmail, setPassengerEmail] = useState('rider@novara.ng');
  const [includeLocalPickup, setIncludeLocalPickup] = useState(true);
  const [pickupAddress, setPickupAddress] = useState('Rayfield, Jos South, Plateau');
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);
  const [pendingPaystack, setPendingPaystack] = useState<{
    reference: string;
    authorizationUrl: string;
    mode: 'live' | 'sandbox';
    amountNgn: number;
    email: string;
    seatNumber: number;
    ticketCode: string;
    itineraryId: string;
    pickupRef?: string;
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const computeAvailableSeats = (trip: IntercityTrip): number[] => {
    if (Array.isArray(trip.available_seat_numbers)) {
      return trip.available_seat_numbers;
    }
    const total = Number(trip.total_seats || 5);
    const booked = new Set(trip.booked_seats || []);
    return Array.from({ length: total }, (_, i) => i + 1).filter((n) => !booked.has(n));
  };

  const load = async (preferredTripId?: string) => {
    try {
      const t = await api<{ trips: IntercityTrip[] }>('/api/mobility/intercity/trips');
      setTrips(t.trips);
      if (t.trips.length > 0) {
        const targetId = preferredTripId || selectedTripId;
        const activeTrip =
          t.trips.find((tr) => tr.id === targetId) ||
          t.trips.find((tr) => computeAvailableSeats(tr).length > 0) ||
          t.trips[0];
        setSelectedTripId(activeTrip.id);
        const openSeats = computeAvailableSeats(activeTrip);
        setSelectedSeat((prev) => (prev && openSeats.includes(prev) ? prev : openSeats[0] ?? null));
      }
      const b = await api<{ bookings: Array<Record<string, unknown>> }>('/api/mobility/intercity/my-bookings');
      setBookings(b.bookings);
    } catch {
      // ignore if unauthenticated for my-bookings
    }
  };

  useEffect(() => {
    load();
    // Auto-verify when returning from hosted Paystack checkout (?reference=... or ?trxref=...)
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('reference') || params.get('trxref');
    if (ref) {
      setVerifyingPaystack(true);
      api<{ verified: boolean; booking: { ticket_code: string; seat_number: number; itinerary_id?: string } }>(
        '/api/mobility/intercity/verify-payment',
        { method: 'POST', body: JSON.stringify({ reference: ref }) }
      )
        .then((res) => {
          setMsg(
            `Paystack payment confirmed! Seat #${res.booking.seat_number} · Ticket ${res.booking.ticket_code}` +
              (res.booking.itinerary_id ? ` · Itinerary ${res.booking.itinerary_id}` : '')
          );
          window.history.replaceState({}, document.title, window.location.pathname);
          load();
        })
        .catch((e) => setErr((e as Error).message))
        .finally(() => setVerifyingPaystack(false));
    }
  }, []);

  const selectTrip = (trip: IntercityTrip) => {
    setSelectedTripId(trip.id);
    const openSeats = computeAvailableSeats(trip);
    setSelectedSeat(openSeats[0] ?? null);
    if (trip.origin_city === 'Abuja' && pickupAddress.includes('Jos')) {
      setPickupAddress('Wuse II, Abuja FCT');
    } else if (trip.origin_city === 'Jos' && pickupAddress.includes('Abuja')) {
      setPickupAddress('Rayfield, Jos South, Plateau');
    }
  };

  const activeTrip = trips.find((t) => t.id === selectedTripId) || trips[0] || null;
  const activeBookedSet = new Set<number>(activeTrip?.booked_seats || []);
  const activeAvailableSeats = activeTrip ? computeAvailableSeats(activeTrip) : [];
  const activeTotalSeats = Number(activeTrip?.total_seats || 5);
  const cabinRows = buildCabinRows(activeTotalSeats);

  const bookTrip = async () => {
    if (!activeTrip) return;
    if (!selectedSeat) {
      setErr('Please tap an available seat in the cabin before checking out.');
      return;
    }
    if (!passengerName.trim() || passengerName.trim().length < 2) {
      setErr('Please enter the passenger full name.');
      return;
    }
    if (!passengerEmail.trim() || !passengerEmail.includes('@')) {
      setErr('Please enter a valid email address for your Paystack receipt and ticket.');
      return;
    }
    setErr('');
    setMsg('');
    setSubmitting(true);
    try {
      const res = await api<{
        itineraryId: string;
        booking: { ticket_code: string; seat_number: number };
        pickupRide: { reference_code: string } | null;
        paystack: {
          authorizationUrl: string;
          reference: string;
          mode: 'live' | 'sandbox';
          amountNgn: number;
          email: string;
        };
      }>('/api/mobility/intercity/book', {
        method: 'POST',
        body: JSON.stringify({
          tripId: activeTrip.id,
          passengerName: passengerName.trim(),
          passengerEmail: passengerEmail.trim(),
          seatNumber: selectedSeat,
          paymentMethod: 'paystack',
          callbackUrl: `${window.location.origin}/intercity`,
          includePickupRide: includeLocalPickup
            ? {
                pickupAddress,
                pickupLat: activeTrip.origin_city === 'Abuja' ? 9.0765 : 9.8524,
                pickupLng: activeTrip.origin_city === 'Abuja' ? 7.4792 : 8.9022
              }
            : undefined
        })
      });

      if (res.paystack.mode === 'live' && res.paystack.authorizationUrl) {
        window.location.href = res.paystack.authorizationUrl;
        return;
      }

      setPendingPaystack({
        reference: res.paystack.reference,
        authorizationUrl: res.paystack.authorizationUrl,
        mode: res.paystack.mode,
        amountNgn: res.paystack.amountNgn,
        email: res.paystack.email,
        seatNumber: res.booking.seat_number,
        ticketCode: res.booking.ticket_code,
        itineraryId: res.itineraryId,
        pickupRef: res.pickupRide?.reference_code
      });
      await load(activeTrip.id);
    } catch (e) {
      setErr((e as Error).message);
      await load(activeTrip.id);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSandboxPaystack = async () => {
    if (!pendingPaystack) return;
    setErr('');
    setVerifyingPaystack(true);
    try {
      await api('/api/mobility/intercity/verify-payment', {
        method: 'POST',
        body: JSON.stringify({ reference: pendingPaystack.reference })
      });
      setMsg(
        `Paystack payment confirmed! Seat #${pendingPaystack.seatNumber} · Ticket ${pendingPaystack.ticketCode} · Itinerary ${pendingPaystack.itineraryId}` +
          (pendingPaystack.pickupRef ? ` · Doorstep pickup ${pendingPaystack.pickupRef} dispatched.` : '')
      );
      setPendingPaystack(null);
      await load(activeTrip?.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setVerifyingPaystack(false);
    }
  };

  const renderCabinSeatButton = (seatNum: number) => {
    const isBooked = activeBookedSet.has(seatNum);
    const isSelected = !isBooked && selectedSeat === seatNum;
    const pos = getSeatPositionLabel(seatNum, activeTotalSeats);

    return (
      <button
        key={seatNum}
        type="button"
        disabled={isBooked}
        onClick={() => setSelectedSeat(seatNum)}
        aria-label={`Seat ${seatNum} ${isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available'}`}
        style={{
          padding: '0.62rem 0.35rem',
          borderRadius: 12,
          border: isSelected
            ? '2px solid #047857'
            : isBooked
              ? '1.5px solid #CBD5E1'
              : '1.5px solid #10B981',
          background: isSelected ? '#00B87C' : isBooked ? '#E2E8F0' : '#FFFFFF',
          color: isSelected ? '#FFFFFF' : isBooked ? '#94A3B8' : '#081B2D',
          cursor: isBooked ? 'not-allowed' : 'pointer',
          display: 'grid',
          gap: 2,
          justifyItems: 'center',
          boxShadow: isSelected ? '0 6px 14px rgba(0, 184, 124, 0.26)' : 'none',
          transition: 'all 0.14s ease'
        }}
      >
        <span style={{ fontWeight: 800, fontSize: '0.84rem' }}>Seat {seatNum}</span>
        <span
          style={{
            fontSize: '0.66rem',
            fontWeight: 700,
            color: isSelected ? '#ECFDF5' : isBooked ? '#94A3B8' : '#047857'
          }}
        >
          {isBooked ? 'Booked' : isSelected ? 'Selected ✓' : pos.short}
        </span>
      </button>
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1.15rem' }}>
      {/* Clean Departure Switcher */}
      <div className="nv-card" style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bus size={20} color="#00B87C" />
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Intercity Travel</h2>
          </div>
          <span className="nv-badge nv-badge-green">No Registration Required</span>
        </div>

        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

        <div className="nv-grid-3">
          {trips.map((t) => {
            const openSeats = computeAvailableSeats(t);
            const totalSeats = Number(t.total_seats || 5);
            const isSelectedTrip = activeTrip?.id === t.id;

            return (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTrip(t)}
                style={{
                  textAlign: 'left',
                  border: isSelectedTrip ? '2px solid #00B87C' : '1px solid #E2E8F0',
                  borderRadius: 12,
                  padding: '0.8rem 0.9rem',
                  display: 'grid',
                  gap: '0.3rem',
                  background: isSelectedTrip ? '#F0FDF8' : '#FFFFFF',
                  cursor: 'pointer',
                  transition: 'all 0.14s ease'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontWeight: 800, color: '#081B2D', fontSize: '0.92rem' }}>{t.route_name}</span>
                  <span style={{ fontWeight: 800, color: '#047857', fontSize: '0.92rem' }}>₦{Number(t.fare_ngn).toLocaleString()}</span>
                </div>
                <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                  {t.vehicle_type} ({totalSeats} + driver)
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: '#64748B' }}>
                  <span>{formatDateTime(t.departure_time)}</span>
                  <strong style={{ color: openSeats.length > 0 ? '#047857' : '#DC2626' }}>
                    {openSeats.length} open
                  </strong>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Front Windshield Cabin UI + Checkout */}
      {activeTrip && (
        <div className="nv-grid-2" style={{ alignItems: 'start' }}>
          <div className="nv-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.02rem' }}>
                  {activeTrip.vehicle_type} · Select Your Seat
                </h3>
                <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: 2 }}>
                  {activeTrip.origin_terminal} → {activeTrip.destination_terminal}
                </div>
              </div>
              <span className="nv-badge nv-badge-green">
                {activeAvailableSeats.length} of {activeTotalSeats} open
              </span>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.76rem', fontWeight: 600, color: '#475569', marginBottom: '0.85rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#FFFFFF', border: '1.5px solid #10B981', display: 'inline-block' }} />
                Available
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#00B87C', border: '1.5px solid #047857', display: 'inline-block' }} />
                Selected
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#E2E8F0', border: '1.5px solid #CBD5E1', display: 'inline-block' }} />
                Booked
              </span>
            </div>

            {/* Front Windshield Vehicle Cabin */}
            <div
              style={{
                maxWidth: 380,
                margin: '0 auto',
                background: '#F8FAFC',
                border: '2px solid #CBD5E1',
                borderRadius: '34px 34px 18px 18px',
                padding: '0.95rem 1rem 1.1rem',
                display: 'grid',
                gap: '0.7rem'
              }}
            >
              <div
                style={{
                  textAlign: 'center',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: '#64748B',
                  borderBottom: '1.5px dashed #CBD5E1',
                  paddingBottom: '0.45rem'
                }}
              >
                FRONT WINDSHIELD · {activeTotalSeats} PASSENGERS + DRIVER ({activeTotalSeats + 1})
              </div>

              {cabinRows.map((row, rIdx) => (
                <div key={rIdx}>
                  <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#64748B', marginBottom: 4 }}>{row.label}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${row.cols}, 1fr)`, gap: '0.5rem' }}>
                    {row.cells.map((cell, cIdx) => {
                      if (cell.kind === 'driver') {
                        return (
                          <div
                            key={`drv-${cIdx}`}
                            style={{
                              padding: '0.62rem 0.35rem',
                              borderRadius: 12,
                              background: '#0F172A',
                              color: '#94A3B8',
                              display: 'grid',
                              gap: 2,
                              justifyItems: 'center',
                              alignContent: 'center'
                            }}
                          >
                            <span style={{ fontWeight: 800, fontSize: '0.76rem', color: '#F8FAFC' }}>DRIVER</span>
                            <span style={{ fontSize: '0.64rem' }}>Cockpit</span>
                          </div>
                        );
                      }
                      if (cell.kind === 'gap') {
                        return (
                          <div
                            key={`gap-${cIdx}`}
                            style={{
                              borderRadius: 10,
                              border: '1px dashed #CBD5E1',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '0.66rem',
                              color: '#94A3B8',
                              fontWeight: 600
                            }}
                          >
                            {cell.label}
                          </div>
                        );
                      }
                      return renderCabinSeatButton(cell.seatNum);
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Direct Seat Checkout via Paystack */}
          <div className="nv-card" style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: '1.02rem' }}>Paystack Checkout</h3>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '0.22rem 0.55rem',
                  borderRadius: 999,
                  background: '#E0F2FE',
                  color: '#0369A1'
                }}
              >
                Secured by Paystack
              </span>
            </div>

            {pendingPaystack ? (
              <div
                style={{
                  border: '1.5px solid #0BA4DB',
                  borderRadius: 14,
                  background: '#F0F9FF',
                  padding: '1rem',
                  display: 'grid',
                  gap: '0.75rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#081B2D', fontSize: '0.95rem' }}>Paystack Payment Prompt</strong>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0369A1' }}>Test / Sandbox Mode</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: '#334155', display: 'grid', gap: 4 }}>
                  <div>Seat reserved: <strong>Seat #{pendingPaystack.seatNumber}</strong> ({pendingPaystack.ticketCode})</div>
                  <div>Payer email: <strong>{pendingPaystack.email}</strong></div>
                  <div>Reference: <code>{pendingPaystack.reference}</code></div>
                  <div>Amount due: <strong style={{ color: '#047857' }}>₦{pendingPaystack.amountNgn.toLocaleString()}</strong></div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="nv-btn nv-btn-primary"
                    style={{ flex: 1, justifyContent: 'center', background: '#0BA4DB' }}
                    disabled={verifyingPaystack}
                    onClick={confirmSandboxPaystack}
                  >
                    {verifyingPaystack ? 'Verifying with Paystack...' : `Confirm Paystack Payment (₦${pendingPaystack.amountNgn.toLocaleString()})`}
                  </button>
                  <button
                    type="button"
                    className="nv-btn nv-btn-outline"
                    onClick={() => setPendingPaystack(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="nv-grid-2" style={{ gap: '0.7rem' }}>
                  <div>
                    <label className="nv-label">Passenger full name</label>
                    <input
                      className="nv-input"
                      placeholder="Full name for manifest & QR ticket"
                      value={passengerName}
                      onChange={(e) => setPassengerName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="nv-label">Email (Paystack receipt)</label>
                    <input
                      className="nv-input"
                      type="email"
                      placeholder="you@example.com"
                      value={passengerEmail}
                      onChange={(e) => setPassengerEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="nv-label">Doorstep pickup address (optional local ride)</label>
                  <input
                    className="nv-input"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    disabled={!includeLocalPickup}
                  />
                  <label style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={includeLocalPickup}
                      onChange={(e) => setIncludeLocalPickup(e.target.checked)}
                    />
                    Include local Novara Ride to {activeTrip.origin_terminal}
                  </label>
                </div>

                <div
                  style={{
                    background: '#F8FAFC',
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: '0.85rem 0.95rem',
                    display: 'grid',
                    gap: '0.45rem',
                    fontSize: '0.84rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748B' }}>Trip</span>
                    <strong>{activeTrip.route_name}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748B' }}>Vehicle</span>
                    <strong>{activeTrip.vehicle_type} ({activeTotalSeats} + driver)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748B' }}>Selected Seat</span>
                    <strong style={{ color: '#047857' }}>
                      {selectedSeat
                        ? `Seat #${selectedSeat} · ${getSeatPositionLabel(selectedSeat, activeTotalSeats).detail}`
                        : 'Tap a seat'}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#64748B' }}>Payment Gateway</span>
                    <strong>Paystack (Card · Transfer · USSD)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: '0.45rem', marginTop: 2 }}>
                    <span style={{ fontWeight: 700, color: '#081B2D' }}>Total Fare</span>
                    <strong style={{ fontSize: '1.12rem', color: '#047857' }}>
                      ₦{Number(activeTrip.fare_ngn).toLocaleString()}
                    </strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="nv-btn nv-btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '0.82rem 1rem', fontSize: '0.95rem', background: '#0BA4DB' }}
                  disabled={!selectedSeat || activeAvailableSeats.length === 0 || submitting || verifyingPaystack}
                  onClick={bookTrip}
                >
                  {submitting
                    ? 'Initializing Paystack Checkout...'
                    : verifyingPaystack
                      ? 'Verifying Paystack Payment...'
                      : selectedSeat
                        ? `Pay ₦${Number(activeTrip.fare_ngn).toLocaleString()} with Paystack · Seat #${selectedSeat}`
                        : 'Trip Sold Out'}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {bookings.length > 0 && (
        <div className="nv-card">
          <h3 style={{ margin: '0 0 0.75rem' }}>My Intercity Tickets</h3>
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead>
                <tr><th>Ticket Code</th><th>Itinerary</th><th>Route</th><th>Departure</th><th>Seat</th><th>Status</th></tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={String(b.id)}>
                    <td><strong>{String(b.ticket_code)}</strong></td>
                    <td><code>{String(b.itinerary_id || '—')}</code></td>
                    <td>{String(b.route_name)}</td>
                    <td>{formatDateTime(b.departure_time)}</td>
                    <td><strong>Seat #{String(b.seat_number)}</strong></td>
                    <td><span className={`nv-badge ${b.checked_in ? 'nv-badge-green' : ''}`}>{b.checked_in ? 'Checked In' : 'Confirmed'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const AirportPage: React.FC = () => {
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Abuja');
  const [destinationAddress, setDestinationAddress] = useState('Wuse II, Abuja FCT');
  const [flightNumber, setFlightNumber] = useState('P4-7122');
  const [flightInfo, setFlightInfo] = useState<{ airline: string; airport: string; status: string } | null>(null);
  const [luggageCount, setLuggageCount] = useState(2);
  const [meetGreet, setMeetGreet] = useState('Driver holding Novara name board at arrivals');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const airportStop =
    city === 'Abuja'
      ? { address: 'Nnamdi Azikiwe International Airport (ABV)', lat: 9.0068, lng: 7.2632 }
      : { address: 'Yakubu Gowon Airport (JOS)', lat: 9.6398, lng: 8.8691 };
  const cityStop =
    city === 'Abuja'
      ? { address: destinationAddress || 'Wuse II, Abuja FCT', lat: 9.0765, lng: 7.4792 }
      : { address: destinationAddress || 'Rayfield, Jos South, Plateau', lat: 9.8524, lng: 8.9022 };

  const requestAirportRide = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ ride: { reference_code: string; estimated_fare_ngn: number } }>('/api/rides/request', {
        method: 'POST',
        body: JSON.stringify({
          city,
          categoryCode: 'airport',
          serviceType: 'airport',
          paymentMethod: 'debit_card',
          stops: [airportStop, cityStop],
          metadata: { flightNumber, luggageCount, meetAndGreet: meetGreet }
        })
      });
      setMsg(`Airport transfer ${res.ride.reference_code} requested (Est. ₦${res.ride.estimated_fare_ngn.toLocaleString()} incl. airport surcharge).`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.9rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plane size={20} color="#00B87C" />
          <h2 style={{ margin: 0 }}>Novara Airport Transfers</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Dedicated airport pickups and drop-offs with flight arrival tracking, luggage allowance, and arrivals terminal meet-and-greet.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Airport Terminal</label>
            <select
              className="nv-select"
              value={city}
              onChange={(e) => {
                const c = e.target.value as 'Jos' | 'Abuja';
                setCity(c);
                setDestinationAddress(c === 'Abuja' ? 'Wuse II, Abuja FCT' : 'Rayfield, Jos South, Plateau');
              }}
            >
              <option value="Abuja">Abuja — Nnamdi Azikiwe (ABV)</option>
              <option value="Jos">Jos — Yakubu Gowon (JOS)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Flight Number</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="nv-input" value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} />
              <button
                type="button"
                className="nv-btn nv-btn-outline"
                onClick={async () => {
                  const res = await api<{ flight: { airline: string; airport: string; status: string } }>(`/api/mobility/flights/${encodeURIComponent(flightNumber)}`);
                  setFlightInfo(res.flight);
                }}
              >
                Check
              </button>
            </div>
            {flightInfo && (
              <div style={{ fontSize: '0.78rem', color: '#047857', marginTop: 4, fontWeight: 600 }}>
                {flightInfo.airline} · {flightInfo.airport} · {flightInfo.status}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="nv-label">Drop-off / City Destination</label>
          <input className="nv-input" value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} />
        </div>
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Luggage Pieces</label>
            <input type="number" className="nv-input" min={0} max={10} value={luggageCount} onChange={(e) => setLuggageCount(Number(e.target.value))} />
          </div>
          <div>
            <label className="nv-label">Meet & Greet Instructions</label>
            <input className="nv-input" value={meetGreet} onChange={(e) => setMeetGreet(e.target.value)} />
          </div>
        </div>
        <button className="nv-btn nv-btn-primary" onClick={requestAirportRide}>Request Airport Transfer</button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <NovaraMap
          city={city}
          height={290}
          markers={[
            { id: 'ap-pickup', lat: airportStop.lat, lng: airportStop.lng, label: airportStop.address, kind: 'pickup' },
            { id: 'ap-dest', lat: cityStop.lat, lng: cityStop.lng, label: cityStop.address, kind: 'destination' }
          ]}
        />
        <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 700, color: '#081B2D', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={16} color="#00B87C" /> Included with Novara Airport
          </div>
          <div style={{ color: '#475569' }}>• Verified executive & comfort vehicles with generous boot capacity</div>
          <div style={{ color: '#475569' }}>• Transparent zone-configured airport surcharge included upfront</div>
          <div style={{ color: '#475569' }}>• 4-digit PIN passenger verification at designated airport pickup bays</div>
        </div>
      </div>
    </div>
  );
};

export const DeliveryPage: React.FC = () => {
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [pickupAddress, setPickupAddress] = useState('Rayfield, Jos South, Plateau');
  const [pickupLat, setPickupLat] = useState(9.8524);
  const [pickupLng, setPickupLng] = useState(8.9022);
  const [deliveryAddress, setDeliveryAddress] = useState('Ahmadu Bello Way, Terminus, Jos');
  const [deliveryLat, setDeliveryLat] = useState(9.9182);
  const [deliveryLng, setDeliveryLng] = useState(8.8895);
  const [senderName, setSenderName] = useState('Chinedu Okafor');
  const [senderPhone, setSenderPhone] = useState('+2348010000002');
  const [receiverName, setReceiverName] = useState('Tunde Adeyemi');
  const [receiverPhone, setReceiverPhone] = useState('+2348091112222');
  const [parcelDescription, setParcelDescription] = useState('Signed legal documents envelope');
  const [sizeCategory, setSizeCategory] = useState<'small' | 'medium' | 'large'>('small');
  const [weightKg, setWeightKg] = useState(1.5);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleCityChange = (c: 'Jos' | 'Abuja') => {
    setCity(c);
    if (c === 'Jos') {
      setPickupAddress('Rayfield, Jos South, Plateau');
      setPickupLat(9.8524); setPickupLng(8.9022);
      setDeliveryAddress('Ahmadu Bello Way, Terminus, Jos');
      setDeliveryLat(9.9182); setDeliveryLng(8.8895);
    } else {
      setPickupAddress('Wuse II, Abuja FCT');
      setPickupLat(9.0765); setPickupLng(7.4792);
      setDeliveryAddress('Aguiyi Ironsi St, Maitama, Abuja');
      setDeliveryLat(9.0882); setDeliveryLng(7.4934);
    }
  };

  const requestDelivery = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ ride: { reference_code: string; verification_pin: string }; parcel: { delivery_pin: string }; estimate: { totalEstimated: number } }>(
        '/api/mobility/delivery/request',
        {
          method: 'POST',
          body: JSON.stringify({
            city,
            pickupAddress,
            pickupLat,
            pickupLng,
            deliveryAddress,
            deliveryLat,
            deliveryLng,
            senderName,
            senderPhone,
            receiverName,
            receiverPhone,
            parcelDescription,
            sizeCategory,
            weightKg
          })
        }
      );
      setMsg(
        `Delivery ${res.ride.reference_code} dispatched (₦${res.estimate.totalEstimated.toLocaleString()}). Pickup PIN: ${res.ride.verification_pin} · Receiver Delivery PIN: ${res.parcel.delivery_pin}`
      );
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Package size={20} color="#00B87C" />
          <h2 style={{ margin: 0 }}>Novara Logistics — Parcel Delivery</h2>
        </div>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Operating City</label>
            <select className="nv-select" value={city} onChange={(e) => handleCityChange(e.target.value as 'Jos' | 'Abuja')}>
              <option value="Jos">Jos</option>
              <option value="Abuja">Abuja</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Parcel Size & Weight (kg)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select className="nv-select" value={sizeCategory} onChange={(e) => setSizeCategory(e.target.value as typeof sizeCategory)}>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
              <input type="number" className="nv-input" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="nv-label">Pickup Address</label>
            <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Drop-off / Delivery Address</label>
            <input className="nv-input" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Sender Name & Phone</label>
            <input className="nv-input" value={senderName} onChange={(e) => setSenderName(e.target.value)} style={{ marginBottom: 6 }} />
            <input className="nv-input" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Receiver Name & Phone</label>
            <input className="nv-input" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} style={{ marginBottom: 6 }} />
            <input className="nv-input" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="nv-label">Parcel Description & Handling Instructions</label>
          <input className="nv-input" value={parcelDescription} onChange={(e) => setParcelDescription(e.target.value)} />
        </div>
        <button className="nv-btn nv-btn-primary" onClick={requestDelivery}>Dispatch Courier Now</button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <NovaraMap
          city={city}
          height={300}
          markers={[
            { id: 'del-pickup', lat: pickupLat, lng: pickupLng, label: 'Parcel Pickup', kind: 'pickup' },
            { id: 'del-drop', lat: deliveryLat, lng: deliveryLng, label: 'Parcel Drop-off', kind: 'destination' }
          ]}
          onSelectPoint={(lat, lng) => {
            setDeliveryLat(lat);
            setDeliveryLng(lng);
            setDeliveryAddress(`Pinned Drop-off (${lat}, ${lng})`);
          }}
        />
        <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 700, color: '#081B2D', display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={16} color="#00B87C" /> Dual-PIN Chain of Custody
          </div>
          <div style={{ color: '#475569' }}>• <strong>Pickup PIN</strong> confirms handoff from sender to verified Novara courier</div>
          <div style={{ color: '#475569' }}>• <strong>Receiver Delivery PIN</strong> required at drop-off to record proof of delivery</div>
          <div style={{ color: '#475569' }}>• Click anywhere on the map to adjust the exact parcel drop-off pin</div>
        </div>
      </div>
    </div>
  );
};

export const CharterPage: React.FC = () => {
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [vehicleType, setVehicleType] = useState('Toyota Sienna (7-Seater Executive)');
  const [pickupAddress, setPickupAddress] = useState('Hill Station Hotel, Jos');
  const [destinationAddress, setDestinationAddress] = useState('Abuja FCT Corporate Round Trip');
  const [tripDate, setTripDate] = useState('2026-12-15');
  const [durationHours, setDurationHours] = useState(8);
  const [passengers, setPassengers] = useState(5);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const submit = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ charter: { id: string } }>('/api/mobility/charter/request', {
        method: 'POST',
        body: JSON.stringify({ city, vehicleType, pickupAddress, destinationAddress, tripDate, durationHours, passengers })
      });
      setMsg(`Charter request ${res.charter.id.slice(0, 8)} submitted for operations quotation.`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Briefcase size={20} color="#00B87C" />
          <h2 style={{ margin: 0 }}>Private Vehicle Charter</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Reserve a dedicated chauffeur-driven vehicle for corporate delegations, weddings, state tours, or multi-stop itineraries.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Origin City</label>
            <select className="nv-select" value={city} onChange={(e) => setCity(e.target.value as 'Jos' | 'Abuja')}>
              <option value="Jos">Jos</option>
              <option value="Abuja">Abuja</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Preferred Vehicle Class</label>
            <select className="nv-select" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
              <option value="Toyota Sienna (7-Seater Executive)">Toyota Sienna (7-Seater Executive)</option>
              <option value="Executive Saloon (4-Seater)">Executive Saloon (4-Seater)</option>
              <option value="Toyota HiAce Bus (14-Seater)">Toyota HiAce Bus (14-Seater)</option>
              <option value="SUV Convoy Package">SUV Convoy Package</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Pickup Location</label>
            <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Destination / Itinerary</label>
            <input className="nv-input" value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Departure Date</label>
            <input type="date" className="nv-input" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="nv-label">Duration (Hrs)</label>
              <input type="number" className="nv-input" min={2} value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))} />
            </div>
            <div>
              <label className="nv-label">Passengers</label>
              <input type="number" className="nv-input" min={1} value={passengers} onChange={(e) => setPassengers(Number(e.target.value))} />
            </div>
          </div>
        </div>
        <button className="nv-btn nv-btn-primary" onClick={submit}>Submit Charter Request</button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Novara Charter Standards</h3>
        <div style={{ display: 'grid', gap: '0.65rem' }}>
          {[
            ['Dedicated Chauffeur', 'Senior Novara-vetted driver assigned exclusively to your group schedule.'],
            ['Flexible Multi-Stop Routing', 'Intra-city executive standby or inter-state Jos ↔ Abuja round-trip packages.'],
            ['Corporate Invoicing', 'Transparent quotation, VAT receipting, and dedicated operations desk support.']
          ].map(([title, desc]) => (
            <div key={title} style={{ padding: '0.85rem', borderRadius: 12, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#081B2D', marginBottom: 3 }}>{title}</div>
              <div style={{ fontSize: '0.83rem', color: '#64748B' }}>{desc}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TerminalPortalPage: React.FC = () => {
  const [ticketCode, setTicketCode] = useState('');
  const [departures, setDepartures] = useState<Array<Record<string, unknown>>>([]);
  const [result, setResult] = useState('');
  const [err, setErr] = useState('');

  const loadDepartures = async () => {
    try {
      const res = await api<{ departures: Array<Record<string, unknown>> }>('/api/terminal/departures');
      setDepartures(res.departures);
    } catch {
      // ignore if not signed in
    }
  };

  useEffect(() => {
    loadDepartures();
  }, []);

  const checkIn = async () => {
    setErr('');
    setResult('');
    try {
      const res = await api<{ booking: { passenger_name: string; seat_number: number } }>('/api/driver/intercity/check-in', {
        method: 'POST',
        body: JSON.stringify({ ticketCode })
      });
      setResult(`Checked in ${res.booking.passenger_name} (Seat ${res.booking.seat_number}).`);
      setTicketCode('');
      loadDepartures();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const setTripStatus = async (tripId: string, status: string) => {
    try {
      await api(`/api/terminal/trips/${tripId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setResult(`Trip status updated to ${formatLabel(status)}.`);
      loadDepartures();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <QrCode size={20} color="#00B87C" />
          <h2 style={{ margin: 0 }}>Terminal Operations Portal</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Verify intercity QR tickets, manage departure boarding status, and monitor seat manifests at Jos Terminus and Abuja Utako.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {result && <div className="nv-banner nv-banner-ok"><CheckCircle2 size={14} /> {result}</div>}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input className="nv-input" style={{ flex: '1 1 220px' }} placeholder="Ticket code (e.g. NVT-123456)" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} />
          <button className="nv-btn nv-btn-primary" onClick={checkIn}>Check In Ticket</button>
        </div>
      </div>

      {departures.map((d) => (
        <div key={String(d.id)} className="nv-card" style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '1rem' }}>{String(d.route_name)}</strong>
                <span className="nv-badge nv-badge-green">{formatLabel(d.status)}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: 3 }}>
                Departs: <strong>{formatDateTime(d.departure_time)}</strong> · {String(d.vehicle_type)} · {String(d.available_seats)}/{String(d.total_seats)} seats free
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="nv-btn nv-btn-outline" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'boarding')}>Set Boarding</button>
              <button className="nv-btn nv-btn-navy" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'departed')}>Mark Departed</button>
              <button className="nv-btn nv-btn-primary" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'arrived')}>Mark Arrived</button>
            </div>
          </div>
          <div style={{ fontSize: '0.84rem', color: '#475569', borderTop: '1px solid #EDF2F7', paddingTop: '0.6rem', display: 'grid', gap: 4 }}>
            {((d.passengers as Array<Record<string, unknown>>) || []).length === 0
              ? 'No passengers booked on this departure yet.'
              : ((d.passengers as Array<Record<string, unknown>>) || []).map((p) => (
                  <div key={String(p.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <span>Seat {String(p.seat_number)} · <strong>{String(p.passenger_name)}</strong> (<code>{String(p.ticket_code)}</code>)</span>
                    <span className={`nv-badge ${p.checked_in ? 'nv-badge-green' : ''}`}>{p.checked_in ? 'Boarded ✓' : 'Awaiting Check-In'}</span>
                  </div>
                ))}
          </div>
        </div>
      ))}
    </div>
  );
};
