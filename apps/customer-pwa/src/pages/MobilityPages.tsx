import React, { useEffect, useState } from 'react';
import { Bus, Plane, Package, Briefcase, QrCode, CheckCircle2 } from 'lucide-react';
import { api } from '../api';

export const IntercityPage: React.FC = () => {
  const [trips, setTrips] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [passengerName, setPassengerName] = useState('Chinedu Okafor');
  const [includeLocalPickup, setIncludeLocalPickup] = useState(true);
  const [pickupAddress, setPickupAddress] = useState('Rayfield, Jos South, Plateau');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = async () => {
    try {
      const t = await api<{ trips: Array<Record<string, unknown>> }>('/api/mobility/intercity/trips');
      setTrips(t.trips);
      const b = await api<{ bookings: Array<Record<string, unknown>> }>('/api/mobility/intercity/my-bookings');
      setBookings(b.bookings);
    } catch {
      // ignore if unauthenticated for my-bookings
    }
  };

  useEffect(() => {
    load();
  }, []);

  const bookTrip = async (tripId: string, originCity: string) => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ itineraryId: string; booking: { ticket_code: string }; pickupRide: { reference_code: string } | null }>(
        '/api/mobility/intercity/book',
        {
          method: 'POST',
          body: JSON.stringify({
            tripId,
            passengerName,
            seatNumber: Math.floor(Math.random() * 6) + 1,
            includePickupRide: includeLocalPickup
              ? {
                  pickupAddress,
                  pickupLat: originCity === 'Abuja' ? 9.0765 : 9.8524,
                  pickupLng: originCity === 'Abuja' ? 7.4792 : 8.9022
                }
              : undefined
          })
        }
      );
      setMsg(
        `Booked! Itinerary ${res.itineraryId} · Ticket ${res.booking.ticket_code}` +
          (res.pickupRide ? ` · Linked doorstep pickup ride ${res.pickupRide.reference_code} dispatched.` : '')
      );
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <div className="nv-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '0.5rem' }}>
          <Bus size={20} color="#00A86B" />
          <h2 style={{ margin: 0 }}>Intercity Scheduled Travel & Combined Itinerary</h2>
        </div>
        <p style={{ margin: '0 0 1rem', color: '#64748B', fontSize: '0.88rem' }}>
          Book a fixed-fare Jos ↔ Abuja Toyota Sienna seat and optionally attach a Novara Ride local pickup straight to the terminal.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

        <div className="nv-grid-2" style={{ marginBottom: '1rem' }}>
          <div>
            <label className="nv-label">Passenger full name</label>
            <input className="nv-input" value={passengerName} onChange={(e) => setPassengerName(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Doorstep pickup address (optional local ride segment)</label>
            <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} disabled={!includeLocalPickup} />
            <label style={{ fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
              <input type="checkbox" checked={includeLocalPickup} onChange={(e) => setIncludeLocalPickup(e.target.checked)} />
              Include local Novara Ride from home to origin terminal
            </label>
          </div>
        </div>

        <div className="nv-grid-3">
          {trips.map((t) => (
            <div key={String(t.id)} style={{ border: '1px solid #E2E8F0', borderRadius: 12, padding: '1rem', display: 'grid', gap: '0.45rem' }}>
              <div style={{ fontWeight: 700, color: '#0A2540' }}>{String(t.route_name)}</div>
              <div style={{ fontSize: '0.82rem', color: '#64748B' }}>
                {String(t.origin_terminal)} → {String(t.destination_terminal)}
              </div>
              <div style={{ fontSize: '0.82rem' }}>{String(t.vehicle_type)} · {String(t.available_seats)} seats left</div>
              <div style={{ fontWeight: 800, fontSize: '1.15rem', color: '#008F5B' }}>₦{Number(t.fare_ngn).toLocaleString()}</div>
              <button className="nv-btn nv-btn-primary" onClick={() => bookTrip(String(t.id), String(t.origin_city))}>
                Book Seat
              </button>
            </div>
          ))}
        </div>
      </div>

      {bookings.length > 0 && (
        <div className="nv-card">
          <h3 style={{ margin: '0 0 0.75rem' }}>My Intercity Tickets</h3>
          <table className="nv-table">
            <thead>
              <tr><th>Ticket Code</th><th>Itinerary</th><th>Route</th><th>Seat</th><th>Status</th></tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={String(b.id)}>
                  <td><strong>{String(b.ticket_code)}</strong></td>
                  <td><code>{String(b.itinerary_id || '-')}</code></td>
                  <td>{String(b.route_name)}</td>
                  <td>Seat {String(b.seat_number)}</td>
                  <td><span className={`nv-badge ${b.checked_in ? 'nv-badge-green' : ''}`}>{b.checked_in ? 'Checked In' : 'Confirmed'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const AirportPage: React.FC = () => {
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Abuja');
  const [flightNumber, setFlightNumber] = useState('P4-7122');
  const [flightInfo, setFlightInfo] = useState<{ airline: string; airport: string; status: string } | null>(null);
  const [luggageCount, setLuggageCount] = useState(2);
  const [meetGreet, setMeetGreet] = useState('Driver holding Novara name board at arrivals');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const requestAirportRide = async () => {
    setErr('');
    setMsg('');
    try {
      const airportStop =
        city === 'Abuja'
          ? { address: 'Nnamdi Azikiwe International Airport (ABV)', lat: 9.0068, lng: 7.2632 }
          : { address: 'Yakubu Gowon Airport (JOS)', lat: 9.6398, lng: 8.8691 };
      const cityStop =
        city === 'Abuja'
          ? { address: 'Wuse II, Abuja FCT', lat: 9.0765, lng: 7.4792 }
          : { address: 'Rayfield, Jos South, Plateau', lat: 9.8524, lng: 8.9022 };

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
    <div className="nv-card" style={{ maxWidth: 680, display: 'grid', gap: '0.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Plane size={20} color="#00A86B" />
        <h2 style={{ margin: 0 }}>Novara Airport Transfers</h2>
      </div>
      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
      <div className="nv-grid-2">
        <div>
          <label className="nv-label">Airport City</label>
          <select className="nv-select" value={city} onChange={(e) => setCity(e.target.value as 'Jos' | 'Abuja')}>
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
            <div style={{ fontSize: '0.78rem', color: '#008F5B', marginTop: 4 }}>
              {flightInfo.airline} · {flightInfo.airport} · {flightInfo.status}
            </div>
          )}
        </div>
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
  );
};

export const DeliveryPage: React.FC = () => {
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [senderName, setSenderName] = useState('Chinedu Okafor');
  const [senderPhone, setSenderPhone] = useState('+2348010000002');
  const [receiverName, setReceiverName] = useState('Tunde Adeyemi');
  const [receiverPhone, setReceiverPhone] = useState('+2348091112222');
  const [parcelDescription, setParcelDescription] = useState('Signed legal documents envelope');
  const [sizeCategory, setSizeCategory] = useState<'small' | 'medium' | 'large'>('small');
  const [weightKg, setWeightKg] = useState(1.5);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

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
            pickupAddress: city === 'Jos' ? 'Rayfield, Jos' : 'Wuse II, Abuja',
            pickupLat: city === 'Jos' ? 9.8524 : 9.0765,
            pickupLng: city === 'Jos' ? 8.9022 : 7.4792,
            deliveryAddress: city === 'Jos' ? 'Terminus, Jos' : 'Maitama, Abuja',
            deliveryLat: city === 'Jos' ? 9.9182 : 9.0882,
            deliveryLng: city === 'Jos' ? 8.8895 : 7.4934,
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
    <div className="nv-card" style={{ maxWidth: 720, display: 'grid', gap: '0.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Package size={20} color="#00A86B" />
        <h2 style={{ margin: 0 }}>Novara Logistics — On-Demand Parcel Delivery</h2>
      </div>
      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
      <div className="nv-grid-2">
        <div>
          <label className="nv-label">City</label>
          <select className="nv-select" value={city} onChange={(e) => setCity(e.target.value as 'Jos' | 'Abuja')}>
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
        <label className="nv-label">Parcel Description</label>
        <input className="nv-input" value={parcelDescription} onChange={(e) => setParcelDescription(e.target.value)} />
      </div>
      <button className="nv-btn nv-btn-primary" onClick={requestDelivery}>Request Parcel Pickup</button>
    </div>
  );
};

export const CharterPage: React.FC = () => {
  const [city, setCity] = useState('Jos');
  const [vehicleType, setVehicleType] = useState('Toyota Sienna (7-Seater)');
  const [pickupAddress, setPickupAddress] = useState('Hill Station Hotel, Jos');
  const [destinationAddress, setDestinationAddress] = useState('Abuja FCT Round Trip');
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
    <div className="nv-card" style={{ maxWidth: 680, display: 'grid', gap: '0.85rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Briefcase size={20} color="#00A86B" />
        <h2 style={{ margin: 0 }}>Private Vehicle Charter</h2>
      </div>
      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
      <div className="nv-grid-2">
        <div>
          <label className="nv-label">City</label>
          <select className="nv-select" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="Jos">Jos</option>
            <option value="Abuja">Abuja</option>
          </select>
        </div>
        <div>
          <label className="nv-label">Vehicle Type</label>
          <input className="nv-input" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
        </div>
        <div>
          <label className="nv-label">Pickup</label>
          <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
        </div>
        <div>
          <label className="nv-label">Destination / Itinerary</label>
          <input className="nv-input" value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} />
        </div>
        <div>
          <label className="nv-label">Date</label>
          <input type="date" className="nv-input" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
        </div>
        <div>
          <label className="nv-label">Hours / Passengers</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input type="number" className="nv-input" value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))} />
            <input type="number" className="nv-input" value={passengers} onChange={(e) => setPassengers(Number(e.target.value))} />
          </div>
        </div>
      </div>
      <button className="nv-btn nv-btn-primary" onClick={submit}>Submit Charter Request</button>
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
      // ignore if not signed in as terminal_ops/admin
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
      setResult(`Trip status updated to ${status}.`);
      loadDepartures();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <QrCode size={20} color="#00A86B" />
          <h2 style={{ margin: 0 }}>Terminal Operations Portal</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Verify intercity QR tickets, manage departure boarding status, and monitor seat manifests at Jos Terminus and Abuja Utako.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {result && <div className="nv-banner nv-banner-ok"><CheckCircle2 size={14} /> {result}</div>}
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input className="nv-input" placeholder="Enter ticket code (e.g. NVT-123456)" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} />
          <button className="nv-btn nv-btn-primary" onClick={checkIn}>Check In</button>
        </div>
      </div>

      {departures.map((d) => (
        <div key={String(d.id)} className="nv-card" style={{ display: 'grid', gap: '0.6rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <strong>{String(d.route_name)}</strong> · {String(d.vehicle_type)} · {String(d.available_seats)}/{String(d.total_seats)} seats free
            </div>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span className="nv-badge nv-badge-green">{String(d.status)}</span>
              <button className="nv-btn nv-btn-outline" style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }} onClick={() => setTripStatus(String(d.id), 'boarding')}>Boarding</button>
              <button className="nv-btn nv-btn-navy" style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }} onClick={() => setTripStatus(String(d.id), 'departed')}>Departed</button>
              <button className="nv-btn nv-btn-primary" style={{ padding: '0.25rem 0.55rem', fontSize: '0.75rem' }} onClick={() => setTripStatus(String(d.id), 'arrived')}>Arrived</button>
            </div>
          </div>
          <div style={{ fontSize: '0.84rem', color: '#475569' }}>
            {((d.passengers as Array<Record<string, unknown>>) || []).length === 0
              ? 'No passengers booked yet.'
              : ((d.passengers as Array<Record<string, unknown>>) || []).map((p) => (
                  <div key={String(p.id)}>
                    Seat {String(p.seat_number)} · <strong>{String(p.passenger_name)}</strong> (<code>{String(p.ticket_code)}</code>) — {p.checked_in ? 'Checked In ✓' : 'Pending'}
                  </div>
                ))}
          </div>
        </div>
      ))}
    </div>
  );
};
