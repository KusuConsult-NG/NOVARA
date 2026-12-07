import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Bus,
  BusFront,
  CarFront,
  KeyRound,
  Truck,
  Plane,
  ShieldCheck,
  Gift,
  Ticket,
  Clock,
  MapPin,
  Download,
  ChevronRight
} from 'lucide-react';
import { AuthUser } from '../api';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'airport' | 'car_hire' | 'logistics';

// Crisp native-style vector icons inside branded medallions
const ServiceIconArt: Record<ServiceCategory, { icon: React.ReactNode; bg: string; color: string }> = {
  intercity: {
    icon: <BusFront size={28} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #0EA5C6 0%, #0891B2 100%)',
    color: '#FFFFFF'
  },
  shuttle: {
    icon: <Bus size={28} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #F4A62A 0%, #E0931B 100%)',
    color: '#0F1E3D'
  },
  city_ride: {
    icon: <CarFront size={28} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #1E3A6E 0%, #0F1E3D 100%)',
    color: '#22D3EE'
  },
  airport: {
    icon: <Plane size={28} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #0891B2 0%, #0F1E3D 100%)',
    color: '#F4A62A'
  },
  car_hire: {
    icon: <KeyRound size={27} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #F4A62A 0%, #D98A12 100%)',
    color: '#0F1E3D'
  },
  logistics: {
    icon: <Truck size={28} strokeWidth={2.1} />,
    bg: 'linear-gradient(135deg, #0EA5C6 0%, #0E5A6F 100%)',
    color: '#FFFFFF'
  }
};

const SERVICE_TILES: Array<{ id: ServiceCategory; label: string; tag: string }> = [
  { id: 'intercity', label: 'Inter-City', tag: 'From ₦16k' },
  { id: 'shuttle', label: 'Shuttle', tag: '₦200/drop' },
  { id: 'city_ride', label: 'City Ride', tag: '₦100/km' },
  { id: 'airport', label: 'Airport', tag: 'Pickup/Drop' },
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

  const [cityService, setCityService] = useState<'on_demand' | 'doorstep_pickup' | 'scheduled'>('on_demand');
  const [airportDirection, setAirportDirection] = useState<'pickup' | 'dropoff'>('pickup');
  const [airportCity, setAirportCity] = useState<'Abuja' | 'Jos'>('Abuja');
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
      if (cityService === 'scheduled') navigate('/ride/schedule');
      else if (cityService === 'doorstep_pickup') navigate('/intercity?pickup=1');
      else navigate('/ride');
      return;
    }
    if (category === 'airport') {
      navigate(`/airport?direction=${airportDirection}&city=${airportCity}`);
      return;
    }
    if (category === 'car_hire') {
      navigate(`/charter?vehicle=${hireOption}`);
      return;
    }
    navigate(`/delivery?service=${logisticsOption}`);
  };

  const renderServiceMenu = (category: ServiceCategory) => (
    <form
      onSubmit={(e) => handleContinue(category, e)}
      style={{
        gridColumn: '1 / -1',
        background: '#FFFFFF',
        color: '#1B2540',
        borderRadius: 18,
        border: '2px solid #F4A62A',
        padding: '1.1rem 1.15rem',
        boxShadow: '0 14px 30px rgba(0, 0, 0, 0.22)',
        display: 'grid',
        gap: '0.85rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.06em', color: '#0891B2', textTransform: 'uppercase' }}>
          {SERVICE_TILES.find((t) => t.id === category)?.label} Menu
        </div>
        <button
          type="button"
          onClick={() => setOpenCategory(null)}
          style={{ background: 'none', border: 'none', color: '#5C6B82', fontWeight: 700, cursor: 'pointer', fontSize: '0.78rem' }}
        >
          Close ✕
        </button>
      </div>

      {category === 'intercity' && (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: '0.65rem', alignItems: 'end' }}>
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
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4, borderTop: '1px solid #EEF2F6', fontSize: '0.78rem' }}>
            <Link to="/manage" style={{ color: '#0891B2', fontWeight: 700 }}>Manage / Verify Ticket →</Link>
            <span style={{ color: '#CBD5E1' }}>·</span>
            <Link to="/intercity?pickup=1" style={{ color: '#0F1E3D', fontWeight: 700 }}>Add ₦100/km Doorstep Pickup →</Link>
          </div>
        </div>
      )}

      {category === 'shuttle' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">JOS–BUKURU SHUTTLE ROUTE</label>
            <select className="nv-select" value={shuttleDirection} onChange={(e) => setShuttleDirection(e.target.value as typeof shuttleDirection)}>
              <option value="jos_bukuru">Terminus (Jos) → Bukuru Express / Gyel</option>
              <option value="bukuru_jos">Bukuru Express / Gyel → Terminus (Jos)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">SEATS (7+1 SHUTTLE · ₦200 / DROP)</label>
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

      {category === 'city_ride' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">SELECT RIDE / PICKUP SERVICE</label>
            <select className="nv-select" value={cityService} onChange={(e) => setCityService(e.target.value as typeof cityService)}>
              <option value="on_demand">On-Demand City Ride (Jos & Abuja)</option>
              <option value="doorstep_pickup">Doorstep Pickup to Terminal (₦100/km)</option>
              <option value="scheduled">Scheduled Local Ride (Pre-book)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'airport' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">AIRPORT SERVICE TYPE</label>
            <select className="nv-select" value={airportDirection} onChange={(e) => setAirportDirection(e.target.value as typeof airportDirection)}>
              <option value="pickup">Airport Pickup (Airport → City)</option>
              <option value="dropoff">Airport Drop-off (City → Airport)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">AIRPORT</label>
            <select className="nv-select" value={airportCity} onChange={(e) => setAirportCity(e.target.value as typeof airportCity)}>
              <option value="Abuja">Abuja — Nnamdi Azikiwe Int'l (ABV)</option>
              <option value="Jos">Jos — Yakubu Gowon Airport (JOS)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
            {airportDirection === 'pickup' ? 'Book Airport Pickup' : 'Book Airport Drop-off'} <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'car_hire' && (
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

      {category === 'logistics' && (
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
  );

  return (
    <div style={{ display: 'grid', gap: '1.3rem' }}>
      {/* Night Navy Hero + Illustrated Icon Grid where each menu opens directly under the selected service */}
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
              Tap a service icon below to open its menu right underneath — no account required.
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

        {/* Illustrated Icon Tiles — Clicking any tile opens its full-width menu directly underneath it, pushing following tiles down */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
            gap: '0.7rem',
            gridAutoFlow: 'dense'
          }}
        >
          {SERVICE_TILES.map((tile) => {
            const isOpen = openCategory === tile.id;
            return (
              <React.Fragment key={tile.id}>
                <button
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
                      width: 56,
                      height: 56,
                      borderRadius: 16,
                      background: ServiceIconArt[tile.id].bg,
                      color: ServiceIconArt[tile.id].color,
                      display: 'grid',
                      placeItems: 'center',
                      boxShadow: '0 6px 14px rgba(0, 0, 0, 0.22)'
                    }}
                  >
                    {ServiceIconArt[tile.id].icon}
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
                {isOpen && renderServiceMenu(tile.id)}
              </React.Fragment>
            );
          })}
        </div>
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

      {/* Novara Miles + Driver App Row */}
      <section className="nv-grid-2">
        <div className="nv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.8rem' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Gift size={20} color="#0891B2" />
            <div style={{ fontSize: '0.86rem' }}>
              <strong style={{ color: '#0F1E3D' }}>Novara Miles:</strong> Book as a guest — or register for <strong>10 rides = 1 free ride</strong>.
            </div>
          </div>
          <Link to={user && !user.isGuest ? '/ride' : '/login'} className="nv-btn nv-btn-green" style={{ padding: '0.5rem 0.95rem', fontSize: '0.82rem' }}>
            {user && !user.isGuest ? 'My Rewards' : 'Join Free'}
          </Link>
        </div>

        <a href="/driver-app/" className="nv-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.8rem', border: '1.5px solid #F4A62A', background: '#FFFDF8' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <Bus size={22} color="#0F1E3D" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0F1E3D' }}>Novara Driver App</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>QR boarding, live GPS, manifests & earnings</div>
            </div>
          </div>
          <ChevronRight size={18} color="#9A5B06" />
        </a>
      </section>
    </div>
  );
};
