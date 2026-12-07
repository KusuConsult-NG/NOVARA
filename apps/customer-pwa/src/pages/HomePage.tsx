import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Car,
  Bus,
  Package,
  Briefcase,
  Plane,
  ShieldCheck,
  Gift,
  Ticket,
  CheckCircle2,
  Clock,
  MapPin,
  Download,
  ChevronRight,
  Truck
} from 'lucide-react';
import { AuthUser } from '../api';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'car_hire' | 'logistics';

const SERVICE_CATEGORIES: Array<{
  id: ServiceCategory;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'intercity',
    title: 'Inter-City Travel',
    subtitle: 'Jos ⇄ Abuja · Bus, Sienna, 406',
    badge: 'From ₦16,000',
    icon: <Bus size={22} />
  },
  {
    id: 'shuttle',
    title: 'Metro Shuttle',
    subtitle: 'Jos–Bukuru · 7+1 Shuttle',
    badge: '₦200 / drop',
    icon: <MapPin size={22} />
  },
  {
    id: 'city_ride',
    title: 'City Ride & Pickup',
    subtitle: 'Local rides, doorstep & airport',
    badge: '₦100/km pickup',
    icon: <Car size={22} />
  },
  {
    id: 'car_hire',
    title: 'Car Hire & Charter',
    subtitle: 'Full vehicle · Events & Corporate',
    badge: 'Chauffeur-driven',
    icon: <Briefcase size={22} />
  },
  {
    id: 'logistics',
    title: 'Logistics & Dispatch',
    subtitle: 'Parcels, bikes, Hi-Jet & cargo',
    badge: 'Dual-PIN proof',
    icon: <Truck size={22} />
  }
];

export const HomePage: React.FC<{ user: AuthUser | null; onInstallApp?: () => void }> = ({ user, onInstallApp }) => {
  const navigate = useNavigate();
  const [category, setCategory] = useState<ServiceCategory>('intercity');

  // Step 2 dynamic sub-service state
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

  const handleContinue = (e: React.FormEvent) => {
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
      {/* Night Navy Above-the-Fold Hero + 2-Step Guided Service Selector */}
      <section
        style={{
          background: 'radial-gradient(circle at 82% 20%, #1C3566 0%, #0F1E3D 62%)',
          color: '#FFFFFF',
          borderRadius: 22,
          padding: 'clamp(1.3rem, 3vw, 2.2rem)',
          boxShadow: '0 20px 44px rgba(15, 30, 61, 0.22)',
          display: 'grid',
          gap: '1.25rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ maxWidth: 640 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.14em', color: '#F4A62A', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              NOVARA TRANSPORT · JOS–BUKURU & JOS ⇄ ABUJA
            </div>
            <h1 style={{ margin: '0 0 0.5rem', fontSize: 'clamp(1.65rem, 3.6vw, 2.45rem)', lineHeight: 1.12, fontWeight: 800, letterSpacing: '-0.025em' }}>
              Choose your ride, shuttle, car hire or dispatch.
            </h1>
            <p style={{ margin: 0, color: '#CBD5E1', fontSize: '0.94rem', lineHeight: 1.5 }}>
              Select the type of trip or logistics service you need below, customize your option, and pay securely on Paystack — no account required.
            </p>
          </div>

          {/* Highly Visible Install App CTA Card right in the Hero */}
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

        {/* STEP 1: Select Type of Ride / Service */}
        <div style={{ display: 'grid', gap: '0.6rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.08em', color: '#22D3EE', textTransform: 'uppercase' }}>
            Step 1 · Select the type of ride or service you want
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 175px), 1fr))',
              gap: '0.65rem'
            }}
          >
            {SERVICE_CATEGORIES.map((item) => {
              const active = category === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCategory(item.id)}
                  style={{
                    textAlign: 'left',
                    borderRadius: 14,
                    padding: '0.85rem 0.9rem',
                    border: active ? '2px solid #F4A62A' : '1px solid rgba(255,255,255,0.16)',
                    background: active ? '#FFFFFF' : 'rgba(255,255,255,0.07)',
                    color: active ? '#0F1E3D' : '#FFFFFF',
                    cursor: 'pointer',
                    display: 'grid',
                    gap: '0.32rem',
                    boxShadow: active ? '0 10px 24px rgba(0,0,0,0.22)' : 'none',
                    transition: 'all 0.14s ease'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: active ? '#0891B2' : '#F4A62A' }}>{item.icon}</span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '0.18rem 0.5rem',
                        borderRadius: 999,
                        background: active ? '#FEF5E4' : 'rgba(244, 166, 42, 0.2)',
                        color: active ? '#9A5B06' : '#F4A62A'
                      }}
                    >
                      {item.badge}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{item.title}</div>
                  <div style={{ fontSize: '0.75rem', opacity: active ? 0.78 : 0.8 }}>{item.subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 2: Tailored Service Details & Instant Continue */}
        <form
          onSubmit={handleContinue}
          style={{
            background: '#FFFFFF',
            color: '#1B2540',
            borderRadius: 18,
            padding: '1.15rem',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
            display: 'grid',
            gap: '0.95rem'
          }}
        >
          <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.07em', color: '#0891B2', textTransform: 'uppercase' }}>
            Step 2 · Customize your {SERVICE_CATEGORIES.find((c) => c.id === category)?.title}
          </div>

          {category === 'intercity' && (
            <>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'one_way', label: 'One-Way Seat' },
                  { id: 'return', label: 'Return Trip' },
                  { id: 'group', label: 'Group Booking (5+ seats · 5% off)' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setIntercityType(tab.id as typeof intercityType)}
                    style={{
                      border: intercityType === tab.id ? 'none' : '1px solid #CBD5E1',
                      background: intercityType === tab.id ? '#0F1E3D' : '#F4F6FA',
                      color: intercityType === tab.id ? '#FFFFFF' : '#1B2540',
                      padding: '0.44rem 0.9rem',
                      borderRadius: 999,
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: '0.65rem', alignItems: 'end' }}>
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
            </>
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
                <label className="nv-label">VEHICLE & FARE</label>
                <input className="nv-input" value="7-Seater Metro Shuttle (7 + Driver) · ₦200/drop" readOnly style={{ fontWeight: 700 }} />
              </div>
              <div>
                <label className="nv-label">SEATS</label>
                <select className="nv-select" value={shuttleSeats} onChange={(e) => setShuttleSeats(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'} (₦{(n * 200).toLocaleString()})</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.92rem' }}>
                Pick Shuttle Seat <ChevronRight size={16} />
              </button>
            </div>
          )}

          {category === 'city_ride' && (
            <div style={{ display: 'grid', gap: '0.8rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))', gap: '0.6rem' }}>
                {[
                  { id: 'on_demand', title: 'On-Demand City Ride', desc: 'Instant pickup across Jos & Abuja' },
                  { id: 'doorstep_pickup', title: 'Doorstep Terminal Pickup', desc: '₦100/km auto-calculated to terminal' },
                  { id: 'scheduled', title: 'Scheduled Ride', desc: 'Pre-book a local ride for later' },
                  { id: 'airport', title: 'Airport Transfer', desc: 'Jos (JOS) & Abuja (ABV) flights' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCityService(opt.id as typeof cityService)}
                    style={{
                      textAlign: 'left',
                      padding: '0.75rem 0.85rem',
                      borderRadius: 12,
                      border: cityService === opt.id ? '2px solid #F4A62A' : '1px solid #CBD5E1',
                      background: cityService === opt.id ? '#FEF5E4' : '#F4F6FA',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F1E3D' }}>{opt.title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#5C6B82', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>
              <button type="submit" className="nv-btn nv-btn-primary" style={{ justifySelf: 'start', padding: '0.75rem 1.4rem' }}>
                Continue to {cityService === 'airport' ? 'Airport Transfer' : cityService === 'doorstep_pickup' ? 'Doorstep Pickup' : cityService === 'scheduled' ? 'Schedule Ride' : 'Book City Ride'} <ChevronRight size={16} />
              </button>
            </div>
          )}

          {category === 'car_hire' && (
            <div style={{ display: 'grid', gap: '0.8rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))', gap: '0.6rem' }}>
                {[
                  { id: 'sienna', title: 'Toyota Sienna (5 + Driver)', desc: 'Executive family & corporate hire' },
                  { id: 'shuttle', title: '7-Seater Shuttle (7 + Driver)', desc: 'Group city tours & events' },
                  { id: 'bus12', title: '12-Seater Bus (12 + Driver)', desc: 'Delegations, weddings & inter-state' },
                  { id: 'peugeot406', title: 'Peugeot 406 (3 + Driver)', desc: 'Private VIP saloon hire' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHireOption(opt.id as typeof hireOption)}
                    style={{
                      textAlign: 'left',
                      padding: '0.75rem 0.85rem',
                      borderRadius: 12,
                      border: hireOption === opt.id ? '2px solid #F4A62A' : '1px solid #CBD5E1',
                      background: hireOption === opt.id ? '#FEF5E4' : '#F4F6FA',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F1E3D' }}>{opt.title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#5C6B82', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>
              <button type="submit" className="nv-btn nv-btn-primary" style={{ justifySelf: 'start', padding: '0.75rem 1.4rem' }}>
                Continue to Car Hire & Charter <ChevronRight size={16} />
              </button>
            </div>
          )}

          {category === 'logistics' && (
            <div style={{ display: 'grid', gap: '0.8rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 185px), 1fr))', gap: '0.6rem' }}>
                {[
                  { id: 'dispatch_bike', title: 'Express Dispatch Bike', desc: 'Fast doorstep delivery within Jos & Abuja' },
                  { id: 'intercity_parcel', title: 'Inter-City Parcel (Jos ⇄ Abuja)', desc: 'Same-day terminal-to-terminal waybill' },
                  { id: 'cargo_hijet', title: 'Cargo · Hi-Jet & Truck', desc: 'Bulk goods, market supplies & moves' },
                  { id: 'doorstep_parcel', title: 'Doorstep Pickup & Drop-off', desc: 'Dual-PIN verified handoff & tracking' }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLogisticsOption(opt.id as typeof logisticsOption)}
                    style={{
                      textAlign: 'left',
                      padding: '0.75rem 0.85rem',
                      borderRadius: 12,
                      border: logisticsOption === opt.id ? '2px solid #F4A62A' : '1px solid #CBD5E1',
                      background: logisticsOption === opt.id ? '#FEF5E4' : '#F4F6FA',
                      cursor: 'pointer'
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F1E3D' }}>{opt.title}</div>
                    <div style={{ fontSize: '0.74rem', color: '#5C6B82', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>
              <button type="submit" className="nv-btn nv-btn-primary" style={{ justifySelf: 'start', padding: '0.75rem 1.4rem' }}>
                Continue to Logistics & Dispatch <ChevronRight size={16} />
              </button>
            </div>
          )}
        </form>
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
