import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, Car, Bus, Package, Briefcase, Plane, ShieldCheck, Gift, Ticket, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { AuthUser } from '../api';

export const HomePage: React.FC<{ user: AuthUser | null }> = ({ user }) => {
  const navigate = useNavigate();
  const [tripMode, setTripMode] = useState<'one_way' | 'return' | 'charter'>('one_way');
  const [fromCity, setFromCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [travelDate, setTravelDate] = useState('2026-12-08');
  const [passengers, setPassengers] = useState(1);

  const toCity = fromCity === 'Jos' ? 'Abuja' : 'Jos';

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (tripMode === 'charter') {
      navigate('/charter');
      return;
    }
    navigate(`/intercity?from=${fromCity}&to=${toCity}&date=${travelDate}&pax=${passengers}&mode=${tripMode}`);
  };

  return (
    <div style={{ display: 'grid', gap: '1.35rem' }}>
      {/* Night Navy Above-the-Fold Hero + Search Form (Design Concept Page 4) */}
      <section
        style={{
          background: 'radial-gradient(circle at 82% 20%, #1C3566 0%, #0F1E3D 62%)',
          color: '#FFFFFF',
          borderRadius: 22,
          padding: 'clamp(1.35rem, 3vw, 2.25rem)',
          boxShadow: '0 20px 44px rgba(15, 30, 61, 0.2)',
          display: 'grid',
          gap: '1.35rem'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>
          <div style={{ maxWidth: 620 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.14em', color: '#F4A62A', textTransform: 'uppercase', marginBottom: '0.6rem' }}>
              DAILY DEPARTURES · JOS ⇄ ABUJA
            </div>
            <h1 style={{ margin: '0 0 0.55rem', fontSize: 'clamp(1.75rem, 3.8vw, 2.55rem)', lineHeight: 1.12, fontWeight: 800, letterSpacing: '-0.025em' }}>
              Your seat between Jos and Abuja, sorted.
            </h1>
            <p style={{ margin: 0, color: '#CBD5E1', fontSize: '0.96rem', lineHeight: 1.55 }}>
              Pick your seat on a live vehicle map, pay securely on Paystack, and meet your verified driver before you leave — no account required.
            </p>
          </div>

          {/* Crisp Novara Vehicle Illustration */}
          <div style={{ flexShrink: 0, display: 'grid', placeItems: 'center' }} aria-hidden="true">
            <svg width="210" height="106" viewBox="0 0 210 106" fill="none">
              <rect x="8" y="14" width="194" height="72" rx="18" fill="#FFFFFF" />
              <path d="M8 32C8 22.0589 16.0589 14 26 14H184C193.941 14 202 22.0589 202 32V34H8V32Z" fill="#F4A62A" />
              <text x="24" y="28" fill="#0F1E3D" fontSize="11" fontWeight="900" fontFamily="Plus Jakarta Sans, sans-serif" letterSpacing="1.5">NOVARA</text>
              <rect x="20" y="42" width="32" height="22" rx="6" fill="#CBD5E1" />
              <rect x="60" y="42" width="32" height="22" rx="6" fill="#CBD5E1" />
              <rect x="100" y="42" width="32" height="22" rx="6" fill="#CBD5E1" />
              <rect x="140" y="42" width="46" height="22" rx="6" fill="#94A3B8" />
              <circle cx="52" cy="86" r="13" fill="#0F1E3D" />
              <circle cx="52" cy="86" r="5" fill="#CBD5E1" />
              <circle cx="158" cy="86" r="13" fill="#0F1E3D" />
              <circle cx="158" cy="86" r="5" fill="#CBD5E1" />
            </svg>
          </div>
        </div>

        {/* Search Card sitting above the fold */}
        <form
          onSubmit={handleSearch}
          style={{
            background: '#FFFFFF',
            color: '#1B2540',
            borderRadius: 18,
            padding: '1.1rem',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
            display: 'grid',
            gap: '0.9rem'
          }}
        >
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            {[
              { id: 'one_way', label: 'One way' },
              { id: 'return', label: 'Return' },
              { id: 'charter', label: 'Charter a vehicle' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTripMode(tab.id as 'one_way' | 'return' | 'charter')}
                style={{
                  border: tripMode === tab.id ? 'none' : '1px solid #E2E8F0',
                  background: tripMode === tab.id ? '#0F1E3D' : '#F8FAFC',
                  color: tripMode === tab.id ? '#FFFFFF' : '#475569',
                  padding: '0.42rem 0.9rem',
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

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))',
              gap: '0.65rem',
              alignItems: 'end'
            }}
          >
            <div>
              <label className="nv-label">FROM</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="nv-input" value={`${fromCity} Terminal`} readOnly style={{ fontWeight: 700 }} />
                <button
                  type="button"
                  title="Swap origin and destination"
                  onClick={() => setFromCity(fromCity === 'Jos' ? 'Abuja' : 'Jos')}
                  style={{
                    flexShrink: 0,
                    width: 40,
                    height: 44,
                    borderRadius: 10,
                    border: '1px solid #CBD5E1',
                    background: '#FEF5E4',
                    color: '#9A5B06',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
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
              <label className="nv-label">PASSENGERS</label>
              <select className="nv-select" value={passengers} onChange={(e) => setPassengers(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'adult' : 'adults'}</option>
                ))}
              </select>
            </div>

            <button type="submit" className="nv-btn nv-btn-primary" style={{ height: 46, fontSize: '0.94rem' }}>
              Find trips
            </button>
          </div>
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
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>Daily departures</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>Shuttle (7+1), Bus (12+1), Sienna (5+1), 406 (3+1)</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <MapPin size={20} color="#0891B2" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>Pick your seat</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>On a live cabin seat map</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <ShieldCheck size={20} color="#0F1E3D" />
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#0F1E3D' }}>Verified drivers</div>
              <div style={{ fontSize: '0.78rem', color: '#5C6B82' }}>ID-checked & GPS tracked</div>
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

      {/* All Novara Mobility Services */}
      <section className="nv-grid-3">
        <Link to="/ride" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <Car size={24} color="#F4A62A" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Local Ride-Hailing</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            On-demand city rides across Jos & Abuja with upfront fares, 4-digit boarding PIN & live tracking.
          </p>
        </Link>

        <Link to="/delivery" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <Package size={24} color="#0891B2" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Parcel Delivery & Waybills</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Send Small, Medium, or Cargo parcels via buses, Hi-Jet & dispatch bikes with receiver PIN verification.
          </p>
        </Link>

        <Link to="/charter" className="nv-card" style={{ display: 'grid', gap: '0.4rem' }}>
          <Briefcase size={24} color="#0F1E3D" />
          <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem' }}>Private Charter & Hire</h3>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#5C6B82' }}>
            Hire a full Sienna, 12-Seater Bus, or Peugeot 406 for weddings, corporate trips & airport runs.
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
