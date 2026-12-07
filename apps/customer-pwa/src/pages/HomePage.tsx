import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bus,
  Package,
  Plane,
  ShieldCheck,
  Gift,
  Ticket,
  CheckCircle2,
  Clock,
  MapPin,
  Download,
  ChevronRight
} from 'lucide-react';
import { AuthUser } from '../api';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'car_hire' | 'logistics';

// Clean illustrated service icon pictures (Night Navy + Novara Cyan + Route Amber)
const ServiceIconArt: Record<ServiceCategory, React.ReactNode> = {
  intercity: (
    <svg width="56" height="44" viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <rect x="4" y="8" width="48" height="24" rx="7" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="1.8" />
      <rect x="4" y="8" width="48" height="7" rx="3.5" fill="#F4A62A" />
      <rect x="9" y="18" width="9" height="7" rx="2" fill="#E0F4FA" />
      <rect x="21" y="18" width="9" height="7" rx="2" fill="#E0F4FA" />
      <rect x="33" y="18" width="14" height="7" rx="2" fill="#22D3EE" />
      <circle cx="15" cy="34" r="5" fill="#0F1E3D" stroke="#F4A62A" strokeWidth="2" />
      <circle cx="41" cy="34" r="5" fill="#0F1E3D" stroke="#F4A62A" strokeWidth="2" />
    </svg>
  ),
  shuttle: (
    <svg width="56" height="44" viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <path d="M7 22L12 11H41L49 20V32H7V22Z" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="14" y="14" width="10" height="7" rx="2" fill="#E0F4FA" />
      <rect x="27" y="14" width="12" height="7" rx="2" fill="#22D3EE" />
      <rect x="7" y="25" width="42" height="3" fill="#F4A62A" />
      <circle cx="16" cy="34" r="5" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
      <circle cx="40" cy="34" r="5" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
    </svg>
  ),
  city_ride: (
    <svg width="56" height="44" viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <path d="M8 24L14 14H38L46 22L50 24V32H6V25L8 24Z" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 16H26V22H12L16 16Z" fill="#E0F4FA" />
      <path d="M29 16H37L42 22H29V16Z" fill="#22D3EE" />
      <rect x="44" y="25" width="5" height="3" rx="1.5" fill="#F4A62A" />
      <circle cx="16" cy="34" r="5" fill="#0F1E3D" stroke="#F4A62A" strokeWidth="2" />
      <circle cx="40" cy="34" r="5" fill="#0F1E3D" stroke="#F4A62A" strokeWidth="2" />
    </svg>
  ),
  car_hire: (
    <svg width="56" height="44" viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <path d="M6 25L13 16H36L45 24V33H6V25Z" fill="#0F1E3D" stroke="#F4A62A" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="15" y="18" width="18" height="6" rx="2" fill="#E0F4FA" />
      <circle cx="43" cy="12" r="6" fill="#F4A62A" />
      <path d="M41 12H46M44 10V14" stroke="#0F1E3D" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="15" cy="34" r="4.8" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
      <circle cx="37" cy="34" r="4.8" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
    </svg>
  ),
  logistics: (
    <svg width="56" height="44" viewBox="0 0 56 44" fill="none" aria-hidden="true">
      <rect x="6" y="12" width="28" height="20" rx="4" fill="#F4A62A" stroke="#0F1E3D" strokeWidth="1.6" />
      <path d="M16 12V20L20 18L24 20V12" fill="#0F1E3D" />
      <path d="M34 18H44L50 25V32H34V18Z" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="37" y="20" width="8" height="5" rx="1.5" fill="#22D3EE" />
      <circle cx="16" cy="34" r="4.8" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
      <circle cx="42" cy="34" r="4.8" fill="#0F1E3D" stroke="#22D3EE" strokeWidth="2" />
    </svg>
  )
};

const SERVICE_TILES: Array<{ id: ServiceCategory; label: string; tag: string }> = [
  { id: 'intercity', label: 'Inter-City', tag: 'From ₦16k' },
  { id: 'shuttle', label: 'Shuttle', tag: '₦200/drop' },
  { id: 'city_ride', label: 'City Ride', tag: '₦100/km' },
  { id: 'car_hire', label: 'Car Hire', tag: 'Charter' },
  { id: 'logistics', label: 'Logistics', tag: 'Dispatch' }
];

export const HomePage: React.FC<{ user: AuthUser | null; onInstallApp?: () => void }> = ({ user, onInstallApp }) => {
  const navigate = useNavigate();
  const [openCategory, setOpenCategory] = useState<ServiceCategory | null>(null);

  // Dynamic dropdown state per service
  const [intercityType, setIntercityType] = useState<'one_way' | 'return' | 'group'>('one_way');
  const [fromCity, setFromCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [travelDate, setTravelDate] = useState('');
  const [passengers, setPassengers] = useState(1);

  const [shuttleDirection, setShuttleDirection] = useState<'jos_bukuru' | 'bukuru_jos'>('jos_bukuru');
  const [shuttleSeats, setShuttleSeats] = useState(1);

  const [cityService, setCityService] = useState<'on_demand' | 'doorstep_pickup' | 'scheduled' | 'airport'>('on_demand');
  const [hireOption, setHireOption] = useState<'sienna' | 'shuttle' | 'bus12' | 'peugeot406'>('sienna');
  const [logisticsOption, setLogisticsOption] = useState<'dispatch_bike' | 'intercity_parcel' | 'cargo_hijet' | 'doorstep_parcel'>('dispatch_bike');

  const toCity = fromCity === 'Jos' ? 'Abuja' : 'Jos';

  const handleToggle = (id: ServiceCategory) => {
    setOpenCategory((prev) => (prev === id ? null : id));
  };

  const handleContinue = (category: ServiceCategory, e: React.FormEvent) => {
    e.preventDefault();
    if (category === 'intercity') {
      const pax = intercityType === 'group' ? Math.max(2, passengers) : passengers;
      navigate(`/intercity?from=${fromCity}&to=${toCity}&date=${travelDate}&pax=${pax}&mode=${intercityType}`);
      return;
    }
    if (category === 'shuttle') {
      navigate(`/intercity?trip=trip-jos-bukuru-shuttle-1&pax=${shuttleSeats}&dir=${shuttleDirection}`);
      return;
    }
    if (category === 'city_ride') {
      if (cityService === 'airport') navigate('/airport');
      else if (cityService === 'scheduled') navigate('/ride/schedule');
      else if (cityService === 'doorstep_pickup') navigate('/intercity?pickup=1');
      else navigate('/ride');
      return;
    }
    if (category === 'car_hire') {
      navigate(`/charter?vehicle=${hireOption}`);
      return;
    }
    navigate(`/delivery?service=${logisticsOption}`);
  };

  return (
    <div style={{ display: 'grid', gap: '1.3rem' }}>
      {/* Night Navy Hero + Illustrated Icon Tiles with Push-Down Dropdown */}
      <section
        style={{
          background: 'radial-gradient(circle at 82% 20%, #1C3566 0%, #0F1E3D 62%)',
          color: '#FFFFFF',
          borderRadius: 22,
          padding: 'clamp(1.25rem, 3vw, 2.1rem)',
          boxShadow: '0 20px 44px rgba(15, 30, 61, 0.22)',
          display: 'grid',
          gap: '1.2rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ maxWidth: 640 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.14em', color: '#F4A62A', textTransform: 'uppercase', marginBottom: '0.45rem' }}>
              NOV-ARA RIDE · JOS–BUKURU & JOS ⇄ ABUJA
            </div>
            <h1 style={{ margin: '0 0 0.45rem', fontSize: 'clamp(1.6rem, 3.5vw, 2.35rem)', lineHeight: 1.12, fontWeight: 800, letterSpacing: '-0.025em' }}>
              Where are you heading today?
            </h1>
            <p style={{ margin: 0, color: '#CBD5E1', fontSize: '0.92rem', lineHeight: 1.5 }}>
              Tap a service icon below to open its options — no account required.
            </p>
          </div>

          {onInstallApp && (
            <button
              type="button"
              onClick={onInstallApp}
              style={{
                background: 'linear-gradient(135deg, #F4A62A 0%, #E0931B 100%)',
                color: '#0F1E3D',
                border: 'none',
                borderRadius: 16,
                padding: '0.85rem 1.2rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                cursor: 'pointer',
                boxShadow: '0 10px 26px rgba(244, 166, 42, 0.38)',
                textAlign: 'left',
                flexShrink: 0
              }}
            >
              <div style={{ width: 40, height: 40, borderRadius: 12, background: '#0F1E3D', color: '#F4A62A', display: 'grid', placeItems: 'center' }}>
                <Download size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 900, fontSize: '0.96rem', lineHeight: 1.15 }}>Install Novara App</div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, opacity: 0.88 }}>Fast booking · Offline QR tickets</div>
              </div>
            </button>
          )}
        </div>

        {/* Illustrated Icon Grid — Picture on top, short label underneath */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))',
            gap: '0.7rem'
          }}
        >
          {SERVICE_TILES.map((tile) => {
            const isOpen = openCategory === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                aria-expanded={isOpen}
                onClick={() => handleToggle(tile.id)}
                style={{
                  borderRadius: 16,
                  padding: '0.95rem 0.6rem 0.85rem',
                  border: isOpen ? '2px solid #F4A62A' : '1px solid rgba(255,255,255,0.16)',
                  background: isOpen ? '#FFFFFF' : 'rgba(255,255,255,0.08)',
                  color: isOpen ? '#0F1E3D' : '#FFFFFF',
                  cursor: 'pointer',
                  display: 'grid',
                  justifyItems: 'center',
                  gap: '0.45rem',
                  boxShadow: isOpen ? '0 12px 26px rgba(0,0,0,0.24)' : 'none',
                  transform: isOpen ? 'translateY(-2px)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                <div
                  style={{
                    width: 68,
                    height: 52,
                    borderRadius: 14,
                    background: isOpen ? '#F4F6FA' : 'rgba(15, 30, 61, 0.55)',
                    display: 'grid',
                    placeItems: 'center'
                  }}
                >
                  {ServiceIconArt[tile.id]}
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', lineHeight: 1.15 }}>{tile.label}</div>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.14rem 0.48rem',
                    borderRadius: 999,
                    background: isOpen ? '#FEF5E4' : 'rgba(244, 166, 42, 0.2)',
                    color: isOpen ? '#9A5B06' : '#F4A62A'
                  }}
                >
                  {tile.tag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Expanded Dropdown Panel — pushes everything below down when a service icon is selected */}
        {openCategory && (
          <form
            onSubmit={(e) => handleContinue(openCategory, e)}
            style={{
              background: '#FFFFFF',
              color: '#1B2540',
              borderRadius: 18,
              border: '2px solid #F4A62A',
              padding: '1.15rem',
              boxShadow: '0 14px 32px rgba(0, 0, 0, 0.2)',
              display: 'grid',
              gap: '0.9rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.06em', color: '#0891B2', textTransform: 'uppercase' }}>
                {SERVICE_TILES.find((t) => t.id === openCategory)?.label} Options
              </div>
              <button
                type="button"
                onClick={() => setOpenCategory(null)}
                style={{ background: 'none', border: 'none', color: '#5C6B82', fontWeight: 700, cursor: 'pointer', fontSize: '0.78rem' }}
              >
                Close ✕
              </button>
            </div>

            {openCategory === 'intercity' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: '0.65rem', alignItems: 'end' }}>
                <div>
                  <label className="nv-label">TRIP TYPE</label>
                  <select className="nv-select" value={intercityType} onChange={(e) => setIntercityType(e.target.value as typeof intercityType)}>
                    <option value="one_way">One-Way Seat</option>
                    <option value="return">Return Trip</option>
                    <option value="group">Group Booking (5+ seats · 5% off)</option>
                  </select>
                </div>
                <div>
                  <label className="nv-label">FROM</label>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input className="nv-input" value={`${fromCity} Terminal`} readOnly style={{ fontWeight: 700 }} />
                    <button
                      type="button"
                      title="Swap origin and destination"
                      onClick={() => setFromCity(fromCity === 'Jos' ? 'Abuja' : 'Jos')}
                      style={{ flexShrink: 0, width: 40, height: 44, borderRadius: 10, border: '1px solid #CBD5E1', background: '#FEF5E4', color: '#9A5B06', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                    >
                      <ArrowLeftRight size={16} />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="nv-label">TO</label>
                  <input className="nv-input" value={`${toCity} Terminal`} readOnly style={{ fontWeight: 700 }} />
                </div>
                <div>
                  <label className="nv-label">DATE</label>
                  <input className="nv-input" type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
                </div>
                <div>
                  <label className="nv-label">SEATS</label>
                  <select className="nv-select" value={passengers} onChange={(e) => setPassengers(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                  Select Seats <ChevronRight size={16} />
                </button>
              </div>
            )}

            {openCategory === 'shuttle' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
                <div>
                  <label className="nv-label">JOS–BUKURU SHUTTLE ROUTE</label>
                  <select className="nv-select" value={shuttleDirection} onChange={(e) => setShuttleDirection(e.target.value as typeof shuttleDirection)}>
                    <option value="jos_bukuru">Terminus (Jos) → Bukuru Express / Gyel</option>
                    <option value="bukuru_jos">Bukuru Express / Gyel → Terminus (Jos)</option>
                  </select>
                </div>
                <div>
                  <label className="nv-label">SEATS (₦200 / DROP)</label>
                  <select className="nv-select" value={shuttleSeats} onChange={(e) => setShuttleSeats(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'} — ₦{(n * 200).toLocaleString()}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                  Pick Shuttle Seat <ChevronRight size={16} />
                </button>
              </div>
            )}

            {openCategory === 'city_ride' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
                <div>
                  <label className="nv-label">SELECT RIDE / PICKUP SERVICE</label>
                  <select className="nv-select" value={cityService} onChange={(e) => setCityService(e.target.value as typeof cityService)}>
                    <option value="on_demand">On-Demand City Ride (Jos & Abuja)</option>
                    <option value="doorstep_pickup">Doorstep Pickup to Terminal (₦100/km)</option>
                    <option value="scheduled">Scheduled Local Ride (Pre-book)</option>
                    <option value="airport">Airport Transfer (Jos JOS / Abuja ABV)</option>
                  </select>
                </div>
                <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                  Continue <ChevronRight size={16} />
                </button>
              </div>
            )}

            {openCategory === 'car_hire' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
                <div>
                  <label className="nv-label">SELECT VEHICLE FOR CAR HIRE / CHARTER</label>
                  <select className="nv-select" value={hireOption} onChange={(e) => setHireOption(e.target.value as typeof hireOption)}>
                    <option value="sienna">Toyota Sienna (5 + Driver) — Executive & Family</option>
                    <option value="shuttle">7-Seater Metro Shuttle (7 + Driver) — Group Tours</option>
                    <option value="bus12">12-Seater Bus (12 + Driver) — Weddings & Corporate</option>
                    <option value="peugeot406">Peugeot 406 (3 + Driver) — Private VIP Saloon</option>
                  </select>
                </div>
                <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                  Request Car Hire Quote <ChevronRight size={16} />
                </button>
              </div>
            )}

            {openCategory === 'logistics' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
                <div>
                  <label className="nv-label">SELECT LOGISTICS / DISPATCH SERVICE</label>
                  <select className="nv-select" value={logisticsOption} onChange={(e) => setLogisticsOption(e.target.value as typeof logisticsOption)}>
                    <option value="dispatch_bike">Express Dispatch Bike (Same-Day City Delivery)</option>
                    <option value="intercity_parcel">Inter-City Parcel Waybill (Jos ⇄ Abuja)</option>
                    <option value="cargo_hijet">Cargo · Hi-Jet & Truck Haulage</option>
                    <option value="doorstep_parcel">Doorstep Parcel Pickup & Drop-off (Dual-PIN)</option>
                  </select>
                </div>
                <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                  Book Logistics & Dispatch <ChevronRight size={16} />
                </button>
              </div>
            )}
          </form>
        )}
      </section>

      {/* 4-Column Trust Strip */}
      <section className="nv-card" style={{ padding: '1rem 1.25rem' }}>
        <div className="nv-grid-4">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Ticket size={20} color="#0891B2" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>From ₦200/drop</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>Jos–Bukuru shuttle · Intercity from ₦16k</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Clock size={20} color="#F4A62A" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>All Vehicle Classes</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>Shuttle (7+1), Bus (12+1), Sienna (5+1), 406 (3+1)</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <MapPin size={20} color="#0891B2" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>₦100/km Pickup</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>Auto-calculated doorstep pickup at checkout</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <ShieldCheck size={20} color="#0F1E3D" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>Verified Drivers</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>ID-checked, GPS tracked & Paystack secured</div>
            </div>
          </div>
        </div>
      </section>

      {/* Warm Amber "Already Booked?" Strip */}
      <section
        style={{
          background: '#FEF5E4',
          border: '1px solid #F9DC9E',
          borderRadius: 16,
          padding: '0.95rem 1.2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.8rem'
        }}
      >
        <div style={{ fontSize: '0.88rem', color: '#1B2540' }}>
          <strong style={{ color: '#9A5B06' }}>Already booked?</strong> Enter your booking reference to view your QR ticket, driver card, change seat, or track a refund.
        </div>
        <Link to="/manage" className="nv-btn nv-btn-outline" style={{ fontWeight: 800 }}>
          Manage booking
        </Link>
      </section>

      {/* Novara Miles (10 Rides = 1 Free Ride) Strip */}
      <section
        style={{
          background: '#FFFFFF',
          border: '1px solid rgba(15, 30, 61, 0.09)',
          borderRadius: 16,
          padding: '1rem 1.2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.8rem'
        }}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Gift size={20} color="#0891B2" />
          <div style={{ fontSize: '0.86rem' }}>
            <strong style={{ color: '#0F1E3D' }}>Novara Miles:</strong> Book as a guest anytime — or register to earn <strong>10 rides for 1 free ride</strong>.
          </div>
        </div>
        <Link to={user && !user.isGuest ? '/ride' : '/login'} className="nv-btn nv-btn-green" style={{ padding: '0.5rem 0.95rem', fontSize: '0.82rem' }}>
          {user && !user.isGuest ? 'View My Rewards' : 'Join Novara Miles'}
        </Link>
      </section>

      {/* Quick Access Directory */}
      <section className="nv-grid-3">
        <Link to="/delivery" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <Package size={24} color="#0891B2" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Logistics & Dispatch</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Send Small, Medium, or Cargo parcels via buses, Hi-Jet & dispatch bikes with Dual-PIN proof.
          </p>
        </Link>

        <Link to="/airport" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <Plane size={24} color="#0891B2" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Airport Transfers</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Yakubu Gowon (Jos) & Nnamdi Azikiwe (Abuja) transfers with flight number tracking.
          </p>
        </Link>

        <Link to="/help" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <CheckCircle2 size={24} color="#F4A62A" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Terminals, Policies & Help</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Jos & Abuja terminal directions, 20kg luggage rules, refund policy & 24/7 hotline 07037294858.
          </p>
        </Link>

        <a href="/driver-app/" className="nv-card" style={{ display: 'grid', gap: '0.4rem', border: '1.5px solid #F4A62A', background: '#FFFDF8' }}>
          <Bus size={24} color="#0F1E3D" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Novara Driver App</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Standalone installable Driver PWA for QR boarding, live trip GPS, pre-trip checks & earnings.
          </p>
        </a>
      </section>
    </div>
  );
};
