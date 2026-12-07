import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Bus, Plane, Package, Briefcase, CalendarClock, ShieldCheck, ArrowRight, Calculator, Gift } from 'lucide-react';

export const HomePage: React.FC<{
  isAdmin?: boolean;
  isRegistered?: boolean;
  onOpenPortalSignIn?: () => void;
  onOpenRegister?: () => void;
}> = ({
  isAdmin = false,
  isRegistered = false,
  onOpenPortalSignIn,
  onOpenRegister
}) => {
  const [activeDrivers, setActiveDrivers] = useState(100);
  const [dailyRides, setDailyRides] = useState(5);
  const [avgFare, setAvgFare] = useState(2500);
  const [commissionPct, setCommissionPct] = useState(15);
  const [operatingDays, setOperatingDays] = useState(26);

  const monthlyRides = activeDrivers * dailyRides * operatingDays;
  const monthlyGross = monthlyRides * avgFare;
  const monthlyCommission = Math.round((monthlyGross * commissionPct) / 100);
  const driverShare = monthlyGross - monthlyCommission;
  const annualCommission = monthlyCommission * 12;

  const services = [
    {
      title: 'Novara Ride',
      desc: 'On-demand city rides in Jos & Abuja with verified drivers, live tracking, and PIN security.',
      to: '/ride',
      icon: Car,
      badge: 'Jos & Abuja'
    },
    {
      title: 'Scheduled Rides',
      desc: 'Pre-book local pickups in advance for early commutes, meetings, and terminal connections.',
      to: '/ride/schedule',
      icon: CalendarClock,
      badge: 'Advance Booking'
    },
    {
      title: 'Intercity Travel',
      desc: 'Scheduled Jos ↔ Abuja Toyota Sienna departures with QR tickets and doorstep pickup links.',
      to: '/intercity',
      icon: Bus,
      badge: '₦22,000 Fixed Fare'
    },
    {
      title: 'Airport Transfers',
      desc: 'Yakubu Gowon (JOS) & Nnamdi Azikiwe (ABV) pickups with flight tracking & meet-and-greet.',
      to: '/airport',
      icon: Plane,
      badge: 'Flight Linked'
    },
    {
      title: 'Parcel Delivery',
      desc: 'On-demand intra-city parcel pickup & delivery with sender/receiver PIN verification.',
      to: '/delivery',
      icon: Package,
      badge: 'Same-Day Dispatch'
    },
    {
      title: 'Private Charter',
      desc: 'Dedicated vehicle hire for corporate teams, family events, and multi-hour itineraries.',
      to: '/charter',
      icon: Briefcase,
      badge: 'Custom Quote'
    }
  ];

  return (
    <div style={{ display: 'grid', gap: '1.5rem' }}>
      <section
        className="nv-card"
        style={{
          background: 'linear-gradient(135deg, #081B2D 0%, #102C46 60%, #065F46 100%)',
          color: '#fff',
          padding: '2.1rem 1.75rem',
          border: 'none'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1.35rem', alignItems: 'center' }}>
          <div style={{ maxWidth: 620 }}>
            <span className="nv-badge" style={{ background: 'rgba(0,184,124,0.22)', color: '#6EE7B7', marginBottom: '0.75rem' }}>
              <ShieldCheck size={14} /> Unified Mobility Platform · Jos & Abuja
            </span>
            <h1 style={{ margin: '0.25rem 0 0.7rem', fontSize: 'clamp(1.55rem, 3.2vw, 2.15rem)', lineHeight: 1.18, letterSpacing: '-0.02em' }}>
              City rides, Jos–Abuja Sienna travel & same-day delivery in one place.
            </h1>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.84)', lineHeight: 1.58, fontSize: '0.95rem' }}>
              Request a nearby verified driver, book an intercity seat with linked doorstep pickup, schedule an airport transfer, or send a parcel across town with PIN-verified handoff.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1.3rem' }}>
              <Link to="/ride" className="nv-btn nv-btn-primary">
                Request a Ride <ArrowRight size={16} />
              </Link>
              <Link to="/intercity" className="nv-btn" style={{ background: 'rgba(255,255,255,0.14)', color: '#fff' }}>
                Book Jos ↔ Abuja Intercity
              </Link>
            </div>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.16)',
              borderRadius: 16,
              padding: '1.15rem 1.25rem',
              flex: '1 1 250px',
              maxWidth: 320
            }}
          >
            <div style={{ fontSize: '0.76rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#6EE7B7', fontWeight: 700, marginBottom: '0.35rem' }}>
              Drive With Novara
            </div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem', marginBottom: '0.4rem' }}>Novara Driver App</div>
            <p style={{ fontSize: '0.83rem', opacity: 0.86, margin: '0 0 0.85rem', lineHeight: 1.45 }}>
              Dedicated driver PWA with live dispatch offers, Wake Lock, foreground GPS, PIN check-in & instant payout requests.
            </p>
            <a
              href="/driver-app/"
              className="nv-btn nv-btn-primary"
              style={{ width: '100%', fontSize: '0.84rem' }}
            >
              Launch Driver App
            </a>
          </div>
        </div>
      </section>

      {/* Guest-friendly & 10-for-1 Loyalty Banner */}
      <section
        className="nv-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          background: '#F0FDF9',
          border: '1px solid #A7F3D0',
          padding: '1.1rem 1.35rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flex: '1 1 280px' }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: '#00B87C', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Gift size={21} />
          </div>
          <div>
            <div style={{ fontWeight: 800, color: '#081B2D', fontSize: '0.98rem' }}>
              Ride instantly without registering — or join Novara Rewards: 10 Rides = 1 Free Ride
            </div>
            <div style={{ fontSize: '0.84rem', color: '#065F46' }}>
              {isRegistered
                ? 'You are enrolled in Novara Rewards! Every 10th paid ride automatically unlocks 1 free ride.'
                : 'Book any ride right away as a guest. Register an account anytime to earn 1 free ride for every 10 completed rides.'}
            </div>
          </div>
        </div>
        {!isRegistered && onOpenRegister && (
          <button type="button" className="nv-btn nv-btn-primary" onClick={onOpenRegister}>
            Register for Free Rides
          </button>
        )}
      </section>

      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.9rem', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Explore Novara Services</h2>
          <span style={{ fontSize: '0.82rem', color: '#64748B' }}>Shared account across all 6 mobility services</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '1.05rem' }}>
          {services.map((s) => {
            const Icon = s.icon;
            return (
              <Link key={s.to} to={s.to} className="nv-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      background: '#E6F9F2',
                      color: '#047857',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Icon size={21} />
                  </div>
                  <span className="nv-badge nv-badge-green">{s.badge}</span>
                </div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#081B2D' }}>{s.title}</div>
                <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B', lineHeight: 1.48 }}>{s.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {isAdmin && (
        <section className="nv-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.65rem' }}>
            <Calculator size={20} color="#00B87C" />
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Management Commission Revenue Simulator</h2>
          </div>
          <p style={{ margin: '0 0 1rem', fontSize: '0.84rem', color: '#64748B' }}>
            Illustrative gross revenue model (excludes payment processing, infrastructure, incentives, taxes and operating costs).
          </p>
          <div className="nv-grid-2">
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              <div>
                <label className="nv-label">Active independent drivers: <strong>{activeDrivers}</strong></label>
                <input type="range" min={10} max={500} value={activeDrivers} onChange={(e) => setActiveDrivers(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="nv-label">Daily rides per driver: <strong>{dailyRides}</strong></label>
                <input type="range" min={1} max={20} value={dailyRides} onChange={(e) => setDailyRides(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="nv-label">Average ride fare: <strong>₦{avgFare.toLocaleString()}</strong></label>
                <input type="range" min={1000} max={10000} step={250} value={avgFare} onChange={(e) => setAvgFare(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
                <div>
                  <label className="nv-label">Commission: <strong>{commissionPct}%</strong></label>
                  <input type="range" min={5} max={30} value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} style={{ width: '100%' }} />
                </div>
                <div>
                  <label className="nv-label">Days / month: <strong>{operatingDays}</strong></label>
                  <input type="range" min={15} max={31} value={operatingDays} onChange={(e) => setOperatingDays(Number(e.target.value))} style={{ width: '100%' }} />
                </div>
              </div>
            </div>

            <div className="nv-grid-2" style={{ alignContent: 'start' }}>
              <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0' }}>
                <div className="nv-label">Monthly Novara Commission</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#047857' }}>₦{monthlyCommission.toLocaleString()}</div>
              </div>
              <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0' }}>
                <div className="nv-label">Driver Share</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#081B2D' }}>₦{driverShare.toLocaleString()}</div>
              </div>
              <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0' }}>
                <div className="nv-label">Monthly Rides / Gross Value</div>
                <div style={{ fontSize: '1.02rem', fontWeight: 700 }}>{monthlyRides.toLocaleString()} rides · ₦{monthlyGross.toLocaleString()}</div>
              </div>
              <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0' }}>
                <div className="nv-label">Annualised Commission</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#081B2D' }}>₦{annualCommission.toLocaleString()}</div>
              </div>
            </div>
          </div>
        </section>
      )}

      <footer style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', padding: '0.5rem 0.25rem', color: '#64748B', fontSize: '0.8rem' }}>
        <span>Novara Transport & Mobility · Jos & Abuja</span>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <a href="/driver-app/" style={{ fontWeight: 600, color: '#081B2D' }}>Driver App</a>
          {onOpenPortalSignIn && (
            <button
              type="button"
              onClick={onOpenPortalSignIn}
              style={{ background: 'none', border: 'none', padding: 0, color: '#081B2D', fontWeight: 600, cursor: 'pointer', fontSize: '0.8rem', fontFamily: 'inherit' }}
            >
              Staff & Fleet Portals
            </button>
          )}
        </div>
      </footer>
    </div>
  );
};
