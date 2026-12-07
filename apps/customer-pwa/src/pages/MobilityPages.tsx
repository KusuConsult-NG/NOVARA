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
  if (totalSeats <= 7) {
    switch (seatNum) {
      case 1:
        return { short: 'Co-Pilot', detail: 'Front Row · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Middle Row · Left Window' };
      case 3:
        return { short: 'Middle', detail: 'Middle Row · Center' };
      case 4:
        return { short: 'Window', detail: 'Middle Row · Right Window' };
      case 5:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 6:
        return { short: 'Middle', detail: 'Rear Row · Center' };
      case 7:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  if (seatNum === 1) return { short: 'Co-Pilot', detail: 'Front Row · Right Window' };
  const row = Math.ceil((seatNum - 1) / 3) + 1;
  const col = (seatNum - 2) % 3;
  const pos = col === 1 ? 'Middle' : 'Window';
  return { short: pos, detail: `Row ${row} · ${col === 0 ? 'Left Window' : col === 1 ? 'Center' : 'Right Window'}` };
}

export const IntercityPage: React.FC = () => {
  const [trips, setTrips] = useState<IntercityTrip[]>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [passengerName, setPassengerName] = useState('Chinedu Okafor');
  const [includeLocalPickup, setIncludeLocalPickup] = useState(true);
  const [pickupAddress, setPickupAddress] = useState('Rayfield, Jos South, Plateau');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const computeAvailableSeats = (trip: IntercityTrip): number[] => {
    if (Array.isArray(trip.available_seat_numbers)) {
      return trip.available_seat_numbers;
    }
    const total = Number(trip.total_seats || 7);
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
  }, []);

  const selectTrip = (trip: IntercityTrip, preferredSeat?: number) => {
    setSelectedTripId(trip.id);
    const openSeats = computeAvailableSeats(trip);
    if (preferredSeat && openSeats.includes(preferredSeat)) {
      setSelectedSeat(preferredSeat);
    } else if (!selectedSeat || !openSeats.includes(selectedSeat)) {
      setSelectedSeat(openSeats[0] ?? null);
    }
    if (trip.origin_city === 'Abuja' && pickupAddress.includes('Jos')) {
      setPickupAddress('Wuse II, Abuja FCT');
    } else if (trip.origin_city === 'Jos' && pickupAddress.includes('Abuja')) {
      setPickupAddress('Rayfield, Jos South, Plateau');
    }
  };

  const activeTrip = trips.find((t) => t.id === selectedTripId) || trips[0] || null;
  const activeBookedSet = new Set<number>(activeTrip?.booked_seats || []);
  const activeAvailableSeats = activeTrip ? computeAvailableSeats(activeTrip) : [];
  const activeTotalSeats = Number(activeTrip?.total_seats || 7);

  // Build cabin rows beyond Seat 1 (Front Co-Pilot): groups of 3 seats per row
  const rearRows: number[][] = [];
  for (let s = 2; s <= activeTotalSeats; s += 3) {
    const row: number[] = [];
    for (let k = s; k < s + 3 && k <= activeTotalSeats; k += 1) {
      row.push(k);
    }
    rearRows.push(row);
  }

  const bookTrip = async () => {
    if (!activeTrip) return;
    if (!selectedSeat) {
      setErr('Please choose an available seat from the cabin map before booking.');
      return;
    }
    if (!passengerName.trim() || passengerName.trim().length < 2) {
      setErr('Please enter the passenger full name.');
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
      }>('/api/mobility/intercity/book', {
        method: 'POST',
        body: JSON.stringify({
          tripId: activeTrip.id,
          passengerName: passengerName.trim(),
          seatNumber: selectedSeat,
          includePickupRide: includeLocalPickup
            ? {
                pickupAddress,
                pickupLat: activeTrip.origin_city === 'Abuja' ? 9.0765 : 9.8524,
                pickupLng: activeTrip.origin_city === 'Abuja' ? 7.4792 : 8.9022
              }
            : undefined
        })
      });
      setMsg(
        `Seat ${res.booking.seat_number} confirmed! Itinerary ${res.itineraryId} · Ticket ${res.booking.ticket_code}` +
          (res.pickupRide ? ` · Doorstep pickup ride ${res.pickupRide.reference_code} dispatched.` : '')
      );
      await load(activeTrip.id);
    } catch (e) {
      setErr((e as Error).message);
      await load(activeTrip.id);
    } finally {
      setSubmitting(false);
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
          padding: '0.65rem 0.45rem',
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
        <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>Seat {seatNum}</span>
        <span
          style={{
            fontSize: '0.68rem',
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
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="nv-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.35rem' }}>
              <Bus size={20} color="#00B87C" />
              <h2 style={{ margin: 0 }}>Intercity Scheduled Travel & Seat Selection</h2>
            </div>
            <p style={{ margin: 0, color: '#64748B', fontSize: '0.88rem' }}>
              Pick your departure below, view real-time open seats inside the Toyota Sienna cabin, and book immediately — no registration required.
            </p>
          </div>
          <span className="nv-badge nv-badge-green">Guest Checkout Ready</span>
        </div>

        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

        <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#475569', marginBottom: '0.6rem' }}>
          1. Choose Departure Trip
        </div>
        <div className="nv-grid-3">
          {trips.map((t) => {
            const openSeats = computeAvailableSeats(t);
            const bookedSet = new Set(t.booked_seats || []);
            const totalSeats = Number(t.total_seats || 7);
            const isSelectedTrip = activeTrip?.id === t.id;

            return (
              <div
                key={t.id}
                onClick={() => selectTrip(t)}
                style={{
                  border: isSelectedTrip ? '2px solid #00B87C' : '1px solid #E2E8F0',
                  borderRadius: 14,
                  padding: '1.05rem',
                  display: 'grid',
                  gap: '0.55rem',
                  background: isSelectedTrip ? '#F0FDF8' : '#FAFBFD',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ fontWeight: 800, color: '#081B2D' }}>{t.route_name}</div>
                  <span className={`nv-badge ${isSelectedTrip ? 'nv-badge-green' : ''}`}>
                    {isSelectedTrip ? 'Selected' : formatLabel(t.status)}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#047857', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} /> Departs: {formatDateTime(t.departure_time)}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                  {t.origin_terminal} → {t.destination_terminal}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.81rem' }}>
                  <span style={{ fontWeight: 600, color: '#334155' }}>{t.vehicle_type}</span>
                  <span style={{ fontWeight: 800, color: openSeats.length > 0 ? '#047857' : '#DC2626' }}>
                    {openSeats.length} of {totalSeats} seats open
                  </span>
                </div>

                {/* Live per-seat availability pills on every departure card */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, paddingTop: 2 }}>
                  {Array.from({ length: totalSeats }, (_, idx) => idx + 1).map((seatNum) => {
                    const taken = bookedSet.has(seatNum);
                    const pickedHere = isSelectedTrip && !taken && selectedSeat === seatNum;
                    return (
                      <button
                        key={seatNum}
                        type="button"
                        disabled={taken}
                        title={taken ? `Seat ${seatNum} is booked` : `Select Seat ${seatNum}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          selectTrip(t, seatNum);
                        }}
                        style={{
                          width: 28,
                          height: 26,
                          borderRadius: 7,
                          fontSize: '0.73rem',
                          fontWeight: 800,
                          border: pickedHere
                            ? '1.5px solid #047857'
                            : taken
                              ? '1px solid #CBD5E1'
                              : '1px solid #10B981',
                          background: pickedHere ? '#00B87C' : taken ? '#E2E8F0' : '#FFFFFF',
                          color: pickedHere ? '#FFFFFF' : taken ? '#94A3B8' : '#047857',
                          textDecoration: taken ? 'line-through' : 'none',
                          cursor: taken ? 'not-allowed' : 'pointer'
                        }}
                      >
                        {seatNum}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                  <div style={{ fontWeight: 800, fontSize: '1.15rem', color: '#081B2D' }}>
                    ₦{Number(t.fare_ngn).toLocaleString()}
                  </div>
                  <button
                    type="button"
                    className={`nv-btn ${isSelectedTrip ? 'nv-btn-primary' : 'nv-btn-outline'}`}
                    style={{ padding: '0.42rem 0.8rem', fontSize: '0.8rem' }}
                    disabled={openSeats.length === 0}
                    onClick={(e) => {
                      e.stopPropagation();
                      selectTrip(t);
                    }}
                  >
                    {openSeats.length === 0
                      ? 'Sold Out'
                      : isSelectedTrip
                        ? `Seat #${selectedSeat ?? openSeats[0]} Active`
                        : 'Select Seat'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {activeTrip && (
        <div className="nv-grid-2" style={{ alignItems: 'start' }}>
          {/* Interactive Cabin Seat Map */}
          <div className="nv-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }}>
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#047857' }}>
                  2. Select Your Seat
                </div>
                <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.05rem' }}>
                  {activeTrip.route_name} · {activeTrip.vehicle_type} Cabin
                </h3>
              </div>
              <span className="nv-badge nv-badge-green">
                {activeAvailableSeats.length} / {activeTotalSeats} Available
              </span>
            </div>

            {/* Seat Legend */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.78rem', fontWeight: 600, color: '#475569', marginBottom: '0.9rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 14, height: 14, borderRadius: 4, background: '#FFFFFF', border: '1.5px solid #10B981', display: 'inline-block' }} />
                Available ({activeAvailableSeats.length})
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 14, height: 14, borderRadius: 4, background: '#00B87C', border: '1.5px solid #047857', display: 'inline-block' }} />
                Your Selection
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 14, height: 14, borderRadius: 4, background: '#E2E8F0', border: '1.5px solid #CBD5E1', display: 'inline-block' }} />
                Booked ({activeBookedSet.size})
              </span>
            </div>

            {/* Top-Down Vehicle Silhouette */}
            <div
              style={{
                maxWidth: 360,
                margin: '0 auto',
                background: '#F8FAFC',
                border: '2px solid #CBD5E1',
                borderRadius: '34px 34px 18px 18px',
                padding: '1rem 1.05rem 1.15rem',
                display: 'grid',
                gap: '0.75rem'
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
                FRONT WINDSHIELD
              </div>

              {/* Front Row: Driver (Left) + Console + Seat 1 (Right) */}
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', marginBottom: 5 }}>Front Cabin</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.55rem' }}>
                  <div
                    style={{
                      padding: '0.65rem 0.45rem',
                      borderRadius: 12,
                      background: '#0F172A',
                      color: '#94A3B8',
                      display: 'grid',
                      gap: 2,
                      justifyItems: 'center',
                      alignContent: 'center'
                    }}
                  >
                    <span style={{ fontWeight: 800, fontSize: '0.78rem', color: '#F8FAFC' }}>DRIVER</span>
                    <span style={{ fontSize: '0.65rem' }}>Cockpit</span>
                  </div>
                  <div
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
                    Console
                  </div>
                  {renderCabinSeatButton(1)}
                </div>
              </div>

              {/* Middle & Rear Passenger Rows */}
              {rearRows.map((rowSeats, rIdx) => (
                <div key={rIdx}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', marginBottom: 5 }}>
                    {rIdx === 0 ? 'Middle Row' : rIdx === 1 ? 'Rear Row' : `Row ${rIdx + 2}`}
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.55rem' }}>
                    {rowSeats.map((seatNum) => renderCabinSeatButton(seatNum))}
                  </div>
                </div>
              ))}
            </div>

            {/* Available seats summary strip */}
            <div
              style={{
                marginTop: '0.95rem',
                padding: '0.75rem 0.9rem',
                borderRadius: 12,
                background: '#F0FDF8',
                border: '1px solid #A7F3D0',
                fontSize: '0.82rem',
                display: 'grid',
                gap: 4
              }}
            >
              <div>
                <strong style={{ color: '#065F46' }}>Open seat numbers:</strong>{' '}
                {activeAvailableSeats.length > 0 ? activeAvailableSeats.map((n) => `#${n}`).join(', ') : 'None (Trip Sold Out)'}
              </div>
              {selectedSeat && (
                <div style={{ color: '#047857', fontWeight: 700 }}>
                  Selected: Seat #{selectedSeat} ({getSeatPositionLabel(selectedSeat, activeTotalSeats).detail})
                </div>
              )}
            </div>
          </div>

          {/* Passenger & Combined Doorstep Pickup Checkout */}
          <div className="nv-card" style={{ display: 'grid', gap: '0.95rem' }}>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#047857' }}>
                3. Passenger & Pickup Details
              </div>
              <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.05rem' }}>Complete Seat Reservation</h3>
            </div>

            <div>
              <label className="nv-label">Passenger full name</label>
              <input
                className="nv-input"
                placeholder="Enter full name for manifest & QR ticket"
                value={passengerName}
                onChange={(e) => setPassengerName(e.target.value)}
              />
            </div>

            <div>
              <label className="nv-label">Doorstep pickup address (optional local ride segment)</label>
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
                Include local Novara Ride from home to {activeTrip.origin_terminal}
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
                <span style={{ color: '#64748B' }}>Route</span>
                <strong>{activeTrip.route_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Departure</span>
                <strong>{formatDateTime(activeTrip.departure_time)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#64748B' }}>Assigned Seat</span>
                <strong style={{ color: '#047857' }}>
                  {selectedSeat
                    ? `Seat #${selectedSeat} · ${getSeatPositionLabel(selectedSeat, activeTotalSeats).short}`
                    : 'None selected'}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #E2E8F0', paddingTop: '0.45rem', marginTop: 2 }}>
                <span style={{ fontWeight: 700, color: '#081B2D' }}>Intercity Seat Fare</span>
                <strong style={{ fontSize: '1.1rem', color: '#047857' }}>
                  ₦{Number(activeTrip.fare_ngn).toLocaleString()}
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="nv-btn nv-btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.8rem 1rem', fontSize: '0.95rem' }}
              disabled={!selectedSeat || activeAvailableSeats.length === 0 || submitting}
              onClick={bookTrip}
            >
              {submitting
                ? 'Reserving Seat...'
                : selectedSeat
                  ? `Book Seat #${selectedSeat} — ₦${Number(activeTrip.fare_ngn).toLocaleString()}`
                  : 'Trip Sold Out'}
            </button>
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
