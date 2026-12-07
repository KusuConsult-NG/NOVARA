import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Bus, Plane, Package, Briefcase, ShieldCheck, ArrowRight, Calculator } from 'lucide-react';

export const HomePage: React.FC = () => {
  // Interactive Commission Revenue Simulator (PRD Section 5)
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
      badge: 'Live in Jos & Abuja'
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
          background: 'linear-gradient(135deg, #0A2540 0%, #13395E 65%, #007A4D 100%)',
          color: '#fff',
          padding: '2rem 1.75rem',
          border: 'none'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1.25rem', alignItems: 'center' }}>
          <div style={{ maxWidth: 620 }}>
            <span className="nv-badge" style={{ background: 'rgba(0,196,140,0.2)', color: '#7FFFD4', marginBottom: '0.75rem' }}>
              <ShieldCheck size={14} /> Unified Mobility Platform · Jos & Abuja
            </span>
            <h1 style={{ margin: '0.35rem 0 0.65rem', fontSize: '2rem', lineHeight: 1.15 }}>
              One Novara account for city rides, intercity Sienna travel & parcel delivery.
            </h1>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.85)', lineHeight: 1.55 }}>
              Request a nearby verified driver, book a Jos–Abuja intercity seat with doorstep terminal rides, schedule airport transfers, or dispatch a local parcel — all backed by real-time tracking and transparent pricing.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1.25rem' }}>
              <Link to="/ride" className="nv-btn nv-btn-primary">
                Request a Ride <ArrowRight size={16} />
              </Link>
              <Link to="/intercity" className="nv-btn" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
                Book Jos ↔ Abuja Intercity
              </Link>
            </div>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.09)',
              border: '1px solid rgba(255,255,255,0.18)',
              borderRadius: 14,
              padding: '1rem 1.25rem',
              minWidth: 250
            }}
          >
            <div style={{ fontSize: '0.8rem', opacity: 0.85, marginBottom: '0.5rem' }}>Dedicated Driver App</div>
            <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: '0.4rem' }}>Novara Driver PWA</div>
            <p style={{ fontSize: '0.82rem', opacity: 0.85, margin: '0 0 0.75rem' }}>
              Independently installable PWA for drivers with Wake Lock, foreground GPS, PIN verification & QR ticket scanning.
            </p>
            <a
              href="http://localhost:5174"
              target="_blank"
              rel="noreferrer"
              className="nv-btn nv-btn-primary"
              style={{ width: '100%', fontSize: '0.84rem' }}
            >
              Open Driver PWA (Port 5174)
            </a>
          </div>
        </div>
      </section>

      <section>
        <h2 style={{ margin: '0 0 0.85rem', fontSize: '1.2rem' }}>Choose a Novara Service</h2>
        <div className="nv-grid-3">
          {services.map((s) => {
            const Icon = s.icon;
            return (
              <Link key={s.to} to={s.to} className="nv-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 10,
                      background: '#ECFDF5',
                      color: '#008F5B',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Icon size={22} />
                  </div>
                  <span className="nv-badge nv-badge-green">{s.badge}</span>
                </div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#0A2540' }}>{s.title}</div>
                <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B', lineHeight: 1.45 }}>{s.desc}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* PRD Section 5: Illustrative Commission Revenue Simulator */}
      <section className="nv-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Calculator size={20} color="#00A86B" />
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Ride-Hailing Commission Revenue Simulator</h2>
        </div>
        <p style={{ margin: '0 0 1rem', fontSize: '0.84rem', color: '#64748B' }}>
          Illustrative gross revenue model (not a forecast; excludes payment processing, infrastructure, incentives, taxes and operating costs).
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
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="nv-label">Novara commission: <strong>{commissionPct}%</strong></label>
                <input type="range" min={5} max={30} value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
              <div>
                <label className="nv-label">Operating days/mo: <strong>{operatingDays}</strong></label>
                <input type="range" min={15} max={31} value={operatingDays} onChange={(e) => setOperatingDays(Number(e.target.value))} style={{ width: '100%' }} />
              </div>
            </div>
          </div>

          <div className="nv-grid-2" style={{ alignContent: 'start' }}>
            <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <div className="nv-label">Monthly Novara Commission</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#008F5B' }}>₦{monthlyCommission.toLocaleString()}</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <div className="nv-label">Driver Share</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0A2540' }}>₦{driverShare.toLocaleString()}</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <div className="nv-label">Monthly Rides / Gross Value</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>{monthlyRides.toLocaleString()} rides · ₦{monthlyGross.toLocaleString()}</div>
            </div>
            <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <div className="nv-label">Annualised Commission</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#0A2540' }}>₦{annualCommission.toLocaleString()}</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
