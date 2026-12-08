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
  ChevronRight,
  Download
} from 'lucide-react';
import { AuthUser } from '../api';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'airport' | 'car_hire' | 'logistics';

const SERVICE_TILES: Array<{
  id: ServiceCategory;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  { id: 'intercity', label: 'Inter-City', hint: 'Jos ⇄ Abuja · From ₦16k', icon: <BusFront size={26} strokeWidth={1.9} /> },
  { id: 'shuttle', label: 'Metro Shuttle', hint: 'Jos–Bukuru · ₦200/drop', icon: <Bus size={26} strokeWidth={1.9} /> },
  { id: 'city_ride', label: 'City Ride', hint: 'Local rides & pickup', icon: <CarFront size={26} strokeWidth={1.9} /> },
  { id: 'airport', label: 'Airport', hint: 'Pickup & drop-off', icon: <Plane size={26} strokeWidth={1.9} /> },
  { id: 'car_hire', label: 'Car Hire', hint: 'Chauffeur charter', icon: <KeyRound size={25} strokeWidth={1.9} /> },
  { id: 'logistics', label: 'Logistics', hint: 'Parcels & dispatch', icon: <Truck size={26} strokeWidth={1.9} /> }
];

export const HomePage: React.FC<{ user: AuthUser | null; onInstallApp?: () => void }> = ({ user, onInstallApp }) => {
  const navigate = useNavigate();
  const [openCategory, setOpenCategory] = useState<ServiceCategory | null>(null);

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
        borderRadius: 16,
        border: '1.5px solid #D97706',
        padding: '1.15rem 1.2rem',
        boxShadow: '0 8px 24px rgba(28, 25, 23, 0.07)',
        display: 'grid',
        gap: '0.9rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <strong style={{ fontSize: '0.92rem', color: '#1C1917' }}>
          {SERVICE_TILES.find((t) => t.id === category)?.label}
        </strong>
        <button
          type="button"
          onClick={() => setOpenCategory(null)}
          style={{ background: 'none', border: 'none', color: '#6B6258', fontWeight: 600, cursor: 'pointer', fontSize: '0.8rem' }}
        >
          Close ✕
        </button>
      </div>

      {category === 'intercity' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: '0.65rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Trip type</label>
            <select className="nv-select" value={intercityType} onChange={(e) => setIntercityType(e.target.value as typeof intercityType)}>
              <option value="one_way">One-way seat</option>
              <option value="return">Return trip</option>
              <option value="group">Group booking (5+ seats · 5% off)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">From</label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input className="nv-input" value={`${fromCity} Terminal`} readOnly style={{ fontWeight: 600 }} />
              <button
                type="button"
                title="Swap cities"
                onClick={() => setFromCity(fromCity === 'Jos' ? 'Abuja' : 'Jos')}
                style={{ flexShrink: 0, width: 42, height: 44, borderRadius: 10, border: '1px solid #D6C9B8', background: '#FAF7F2', color: '#78350F', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ArrowLeftRight size={15} />
              </button>
            </div>
          </div>
          <div>
            <label className="nv-label">To</label>
            <input className="nv-input" value={`${toCity} Terminal`} readOnly style={{ fontWeight: 600 }} />
          </div>
          <div>
            <label className="nv-label">Date</label>
            <input className="nv-input" type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Seats</label>
            <select className="nv-select" value={passengers} onChange={(e) => setPassengers(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'shuttle' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Jos–Bukuru shuttle route</label>
            <select className="nv-select" value={shuttleDirection} onChange={(e) => setShuttleDirection(e.target.value as typeof shuttleDirection)}>
              <option value="jos_bukuru">Terminus (Jos) → Bukuru Express / Gyel</option>
              <option value="bukuru_jos">Bukuru Express / Gyel → Terminus (Jos)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Seats (7-seater · ₦200 per drop)</label>
            <select className="nv-select" value={shuttleSeats} onChange={(e) => setShuttleSeats(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'} — ₦{(n * 200).toLocaleString()}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Pick Shuttle Seat <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'city_ride' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Choose ride option</label>
            <select className="nv-select" value={cityService} onChange={(e) => setCityService(e.target.value as typeof cityService)}>
              <option value="on_demand">On-Demand City Ride (Jos & Abuja)</option>
              <option value="doorstep_pickup">Doorstep Pickup to Terminal (₦100/km)</option>
              <option value="scheduled">Scheduled Local Ride</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'airport' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Service direction</label>
            <select className="nv-select" value={airportDirection} onChange={(e) => setAirportDirection(e.target.value as typeof airportDirection)}>
              <option value="pickup">Airport Pickup (Airport → City)</option>
              <option value="dropoff">Airport Drop-off (City → Airport)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Airport</label>
            <select className="nv-select" value={airportCity} onChange={(e) => setAirportCity(e.target.value as typeof airportCity)}>
              <option value="Abuja">Abuja — Nnamdi Azikiwe Int'l (ABV)</option>
              <option value="Jos">Jos — Yakubu Gowon Airport (JOS)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'car_hire' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Select vehicle for hire</label>
            <select className="nv-select" value={hireOption} onChange={(e) => setHireOption(e.target.value as typeof hireOption)}>
              <option value="sienna">Toyota Sienna (5 + Driver)</option>
              <option value="shuttle">7-Seater Metro Shuttle (7 + Driver)</option>
              <option value="bus12">12-Seater Bus (12 + Driver)</option>
              <option value="peugeot406">Peugeot 406 (3 + Driver)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Request Quote <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'logistics' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.7rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Select delivery or dispatch service</label>
            <select className="nv-select" value={logisticsOption} onChange={(e) => setLogisticsOption(e.target.value as typeof logisticsOption)}>
              <option value="dispatch_bike">Express Dispatch Bike (Same-Day)</option>
              <option value="intercity_parcel">Inter-City Parcel (Jos ⇄ Abuja)</option>
              <option value="cargo_hijet">Cargo · Hi-Jet & Truck</option>
              <option value="doorstep_parcel">Doorstep Parcel Pickup & Drop-off</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46 }}>
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}
    </form>
  );

  return (
    <div style={{ display: 'grid', gap: '1.5rem', maxWidth: 880, margin: '0 auto' }}>
      {/* Warm, Calm Editorial Welcome */}
      <section style={{ paddingTop: '0.4rem', display: 'grid', gap: '0.45rem' }}>
        <h1 style={{ margin: 0, fontSize: 'clamp(1.65rem, 3.6vw, 2.25rem)', fontWeight: 800, letterSpacing: '-0.025em', color: '#1C1917', lineHeight: 1.18 }}>
          Where can we take you today?
        </h1>
        <p style={{ margin: 0, color: '#6B6258', fontSize: '0.96rem', lineHeight: 1.55 }}>
          Pick a service below to get started. No account needed — pay securely on Paystack.
        </p>
      </section>

      {/* Clean 6-Service Icon Picker — selecting one expands its menu directly underneath and pushes others down */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '0.85rem',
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
                  background: '#FFFFFF',
                  border: isOpen ? '2px solid #D97706' : '1px solid #E7E0D6',
                  borderRadius: 16,
                  padding: '1.1rem 0.75rem 1rem',
                  cursor: 'pointer',
                  display: 'grid',
                  justifyItems: 'center',
                  gap: '0.55rem',
                  boxShadow: isOpen ? '0 8px 20px rgba(217, 119, 6, 0.14)' : '0 2px 8px rgba(28, 25, 23, 0.04)',
                  transition: 'all 0.14s ease'
                }}
              >
                <div
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: 15,
                    background: isOpen ? '#FEF3C7' : '#F3EDE4',
                    color: isOpen ? '#B45309' : '#1C1917',
                    display: 'grid',
                    placeItems: 'center'
                  }}
                >
                  {tile.icon}
                </div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#1C1917', lineHeight: 1.15 }}>
                  {tile.label}
                </div>
                <div style={{ fontSize: '0.73rem', color: '#6B6258', fontWeight: 500, textAlign: 'center' }}>
                  {tile.hint}
                </div>
              </button>
              {isOpen && renderServiceMenu(tile.id)}
            </React.Fragment>
          );
        })}
      </section>

      {/* Single Calm Utility Bar (Manage Booking · Rewards · Install App) */}
      <section
        style={{
          background: '#F3EDE4',
          borderRadius: 16,
          padding: '1rem 1.2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.8rem',
          fontSize: '0.86rem'
        }}
      >
        <div style={{ color: '#44403C' }}>
          <strong>Already booked?</strong> View your QR ticket, change seat, or track a refund.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
          <Link to="/manage" className="nv-btn nv-btn-outline" style={{ padding: '0.45rem 0.9rem', minHeight: 38, fontSize: '0.82rem' }}>
            Manage booking
          </Link>
          <Link to={user && !user.isGuest ? '/ride' : '/login'} className="nv-btn nv-btn-outline" style={{ padding: '0.45rem 0.9rem', minHeight: 38, fontSize: '0.82rem' }}>
            {user && !user.isGuest ? 'Novara Miles' : '10 Rides = 1 Free'}
          </Link>
          {onInstallApp && (
            <button type="button" onClick={onInstallApp} className="nv-btn nv-btn-primary" style={{ padding: '0.45rem 0.9rem', minHeight: 38, fontSize: '0.82rem' }}>
              <Download size={14} /> Install App
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
