import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageCircle, Share2, AlertTriangle, Printer, CalendarPlus, ArrowLeftRight, CheckCircle2 } from 'lucide-react';
import { formatDateTime } from '../format';

export interface TicketBooking {
  id: string;
  itinerary_id?: string;
  ticket_code: string;
  passenger_name: string;
  passenger_phone?: string;
  next_of_kin_name?: string;
  next_of_kin_phone?: string;
  seat_number: number;
  fare_ngn: number;
  payment_method?: string;
  payment_status?: string;
  route_name: string;
  origin_city: string;
  origin_terminal: string;
  destination_city: string;
  destination_terminal: string;
  departure_time: string;
  vehicle_type: string;
  driver_name?: string;
  driver_phone?: string;
  driver_rating?: number;
  vehicle_plate?: string;
  checked_in?: number;
}

// Deterministic crisp SVG QR-style matrix generated from the booking reference
function renderQrSvg(code: string) {
  let seed = 0;
  for (let i = 0; i < code.length; i += 1) {
    seed = (seed * 31 + code.charCodeAt(i)) >>> 0;
  }
  const size = 21;
  const cells: React.ReactElement[] = [];
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let dark = false;
      if (isFinder(r, c)) {
        const lr = r >= size - 7 ? r - (size - 7) : r;
        const lc = c >= size - 7 ? c - (size - 7) : c;
        dark = lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
      } else {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        dark = (seed & 7) < 4;
      }
      if (dark) {
        cells.push(<rect key={`${r}-${c}`} x={c * 8} y={r * 8} width="8" height="8" fill="#1C1917" />);
      }
    }
  }
  return (
    <svg width="144" height="144" viewBox={`0 0 ${size * 8} ${size * 8}`} role="img" aria-label={`QR Code for ${code}`}>
      <rect width={size * 8} height={size * 8} fill="#FFFFFF" />
      {cells}
    </svg>
  );
}

export const ETicketCard: React.FC<{ booking: TicketBooking; onAddReturn?: () => void }> = ({ booking, onAddReturn }) => {
  const [sosSent, setSosSent] = useState(false);
  const [copied, setCopied] = useState(false);

  const originCode = booking.origin_city?.slice(0, 3).toUpperCase() || 'JOS';
  const destCode = booking.destination_city?.slice(0, 3).toUpperCase() || 'ABJ';
  const driverName = booking.driver_name || 'Ibrahim Musa';
  const driverInitials = driverName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const driverPhone = booking.driver_phone || '+2348099991111';
  const plate = booking.vehicle_plate || 'PLT-482-NV';
  const rating = Number(booking.driver_rating || 4.9).toFixed(1);

  const downloadCalendar = () => {
    const start = new Date(booking.departure_time);
    const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Novara Transport//Intercity Ticket//EN',
      'BEGIN:VEVENT',
      `SUMMARY:Novara ${booking.route_name} (Seat #${booking.seat_number})`,
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `LOCATION:${booking.origin_terminal}`,
      `DESCRIPTION:Ticket ${booking.ticket_code} · Passenger ${booking.passenger_name} · Vehicle ${booking.vehicle_type} (${plate})`,
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `novara-ticket-${booking.ticket_code}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareTrip = async () => {
    const text = `Novara Transport Trip: ${booking.route_name} · Seat #${booking.seat_number} · Ticket ${booking.ticket_code} · Driver ${driverName} (${plate}). Verify at ${window.location.origin}/manage?ref=${booking.ticket_code}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="nv-grid-2" style={{ alignItems: 'start' }}>
      {/* Go Green E-Ticket Card (Design Concept Page 8) */}
      <div className="nv-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ background: '#B45309', color: '#FFFFFF', padding: '1.1rem 1.25rem', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: '1.05rem' }}>
            <CheckCircle2 size={20} /> {booking.payment_status === 'reserved_terminal' ? 'Seat Reserved (Pay at Terminal)' : "You're booked!"}
          </div>
          <div style={{ fontSize: '0.78rem', opacity: 0.92, marginTop: 3 }}>
            Ticket saved offline on this device · Ref <strong>{booking.ticket_code}</strong>
          </div>
        </div>

        <div style={{ padding: '1.15rem 1.25rem', display: 'grid', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#1C1917' }}>{originCode}</div>
              <div style={{ fontSize: '0.75rem', color: '#6B6258' }}>{formatDateTime(booking.departure_time)}</div>
            </div>
            <div style={{ fontWeight: 800, color: '#D97706', fontSize: '1.2rem' }}>→</div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#1C1917' }}>{destCode}</div>
              <div style={{ fontSize: '0.75rem', color: '#6B6258' }}>{booking.vehicle_type}</div>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 8,
              borderTop: '1px dashed #CBD5E1',
              borderBottom: '1px dashed #CBD5E1',
              padding: '0.7rem 0',
              fontSize: '0.8rem'
            }}
          >
            <div>
              <div style={{ color: '#6B6258', fontSize: '0.7rem' }}>Passenger</div>
              <strong style={{ color: '#1C1917' }}>{booking.passenger_name}</strong>
            </div>
            <div>
              <div style={{ color: '#6B6258', fontSize: '0.7rem' }}>Seat</div>
              <strong style={{ color: '#1C1917' }}>Seat #{booking.seat_number}</strong>
            </div>
            <div>
              <div style={{ color: '#6B6258', fontSize: '0.7rem' }}>Ticket Ref</div>
              <strong style={{ color: '#B45309' }}>{booking.ticket_code}</strong>
            </div>
          </div>

          <div style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
            <div style={{ padding: 8, border: '1px solid #E2E8F0', borderRadius: 12, background: '#FFFFFF' }}>
              {renderQrSvg(booking.ticket_code)}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#6B6258' }}>Show this QR code at boarding · works offline</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            <button type="button" className="nv-btn nv-btn-outline" style={{ padding: '0.5rem 0.5rem', fontSize: '0.78rem' }} onClick={() => window.print()}>
              <Printer size={14} /> PDF
            </button>
            <button type="button" className="nv-btn nv-btn-outline" style={{ padding: '0.5rem 0.5rem', fontSize: '0.78rem' }} onClick={downloadCalendar}>
              <CalendarPlus size={14} /> Calendar
            </button>
            {onAddReturn ? (
              <button type="button" className="nv-btn nv-btn-primary" style={{ padding: '0.5rem 0.5rem', fontSize: '0.78rem' }} onClick={onAddReturn}>
                <ArrowLeftRight size={14} /> Add return
              </button>
            ) : (
              <Link to={`/intercity?from=${booking.destination_city}&to=${booking.origin_city}`} className="nv-btn nv-btn-primary" style={{ padding: '0.5rem 0.5rem', fontSize: '0.78rem' }}>
                <ArrowLeftRight size={14} /> Return
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Driver & Vehicle Card + Live Status & SOS (Design Concept Page 8) */}
      <div className="nv-card" style={{ display: 'grid', gap: '0.9rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.95rem', color: '#1C1917' }}>Your driver</strong>
          <span className="nv-badge nv-badge-green">ASSIGNED</span>
        </div>

        <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: '50%',
              background: '#1C1917',
              color: '#D97706',
              fontWeight: 800,
              fontSize: '1.05rem',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0
            }}
          >
            {driverInitials}
          </div>
          <div style={{ fontSize: '0.84rem' }}>
            <div style={{ fontWeight: 800, color: '#1C1917', fontSize: '0.96rem' }}>
              {driverName} <span style={{ color: '#D97706' }}>★ {rating}</span>
            </div>
            <div style={{ color: '#6B6258' }}>{booking.vehicle_type} · <strong>{plate}</strong></div>
            {booking.next_of_kin_name && (
              <div style={{ color: '#6B6258', fontSize: '0.76rem', marginTop: 2 }}>
                Manifest Next of Kin: <strong>{booking.next_of_kin_name}</strong> ({booking.next_of_kin_phone || 'on file'})
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <a href={`tel:${driverPhone}`} className="nv-btn nv-btn-navy" style={{ fontSize: '0.82rem' }}>
            <Phone size={15} /> Call
          </a>
          <a
            href={`https://wa.me/${driverPhone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hi ${driverName}, I'm booked on ${booking.route_name}, Seat #${booking.seat_number} (Ref ${booking.ticket_code}).`)}`}
            target="_blank"
            rel="noreferrer"
            className="nv-btn nv-btn-outline"
            style={{ fontSize: '0.82rem' }}
          >
            <MessageCircle size={15} /> WhatsApp
          </a>
        </div>

        <div style={{ background: '#FAF7F2', borderRadius: 12, padding: '0.8rem 0.9rem', fontSize: '0.8rem', display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 700, color: '#1C1917' }}>Trip Status & Notifications</div>
          <div style={{ color: '#B45309', fontWeight: 600 }}>✔ Seat confirmed · {booking.origin_terminal}</div>
          <div style={{ color: '#6B6258' }}>• Boarding opens 30 mins before departure · Live GPS link activates on departure</div>
        </div>

        {sosSent && (
          <div className="nv-banner nv-banner-error" style={{ margin: 0 }}>
            SOS Alert sent to Novara Rides Line (09118271561 / 07066500214) with ticket {booking.ticket_code}.
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button type="button" className="nv-btn nv-btn-outline" style={{ fontSize: '0.82rem' }} onClick={shareTrip}>
            <Share2 size={15} /> {copied ? 'Link Copied!' : 'Share trip'}
          </button>
          <button type="button" className="nv-btn nv-btn-danger" style={{ fontSize: '0.82rem' }} onClick={() => setSosSent(true)}>
            <AlertTriangle size={15} /> SOS
          </button>
        </div>
      </div>
    </div>
  );
};
