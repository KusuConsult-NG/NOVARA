import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { LogOut, WifiOff, Download, Home, Car, Bus, Package, LayoutDashboard } from 'lucide-react';
import { api, AuthUser, clearSession, getStoredUser, setSession } from './api';
import { HomePage } from './pages/HomePage';
import { RidePage } from './pages/RidePage';
import { AirportPage, CharterPage, DeliveryPage, IntercityPage, TerminalPortalPage } from './pages/MobilityPages';
import { AdminPortal } from './pages/AdminPortal';
import { FleetPortal } from './pages/FleetPortal';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const SharedRideViewer: React.FC = () => {
  const { token } = useParams();
  const [ride, setRide] = useState<Record<string, unknown> | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!token) return;
    api<{ ride: Record<string, unknown> }>(`/api/rides/shared/${token}`)
      .then((res) => setRide(res.ride))
      .catch((e) => setErr((e as Error).message));
  }, [token]);

  if (err) return <div className="nv-banner nv-banner-error">{err}</div>;
  if (!ride) return <div className="nv-card">Loading shared Novara trip...</div>;
  return (
    <div className="nv-card" style={{ maxWidth: 640, margin: '0 auto', display: 'grid', gap: '0.6rem' }}>
      <h2 style={{ margin: 0 }}>Shared Novara Trip — {String(ride.reference_code)}</h2>
      <div><strong>Status:</strong> <span className="nv-badge nv-badge-green">{String(ride.status)}</span></div>
      <div><strong>City / Category:</strong> {String(ride.city)} · {String(ride.category_code)}</div>
      {ride.driver ? (
        <div><strong>Driver:</strong> {String((ride.driver as Record<string, unknown>).full_name)} · {String((ride.driver as Record<string, unknown>).plate_number)}</div>
      ) : null}
      <div style={{ fontSize: '0.82rem', color: '#64748B' }}>Passenger PIN and payment details are hidden for safety.</div>
    </div>
  );
};

const Shell: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(getStoredUser());
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('customer@novara.ng');
  const [password, setPassword] = useState('novara123');
  const [authError, setAuthError] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const location = useLocation();

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  const login = async (targetEmail = email, targetPass = password) => {
    setAuthError('');
    try {
      const res = await api<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail, password: targetPass })
      });
      setSession(res.token, res.user);
      setUser(res.user);
      setShowAuth(false);
    } catch (e) {
      setAuthError((e as Error).message);
    }
  };

  const register = async () => {
    setAuthError('');
    try {
      const res = await api<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone, password, role: 'customer', preferredCity: 'Jos' })
      });
      setSession(res.token, res.user);
      setUser(res.user);
      setShowAuth(false);
    } catch (e) {
      setAuthError((e as Error).message);
    }
  };

  const logout = () => {
    clearSession();
    setUser(null);
  };

  return (
    <div>
      <header className="nv-header">
        <Link to="/" className="nv-brand">
          <span className="nv-brand-badge">N</span>
          <span>NOVARA</span>
        </Link>

        <nav className="nv-nav">
          <Link to="/ride" className={location.pathname.startsWith('/ride') ? 'active' : ''}>Ride</Link>
          <Link to="/intercity" className={location.pathname === '/intercity' ? 'active' : ''}>Intercity</Link>
          <Link to="/airport" className={location.pathname === '/airport' ? 'active' : ''}>Airport</Link>
          <Link to="/delivery" className={location.pathname === '/delivery' ? 'active' : ''}>Delivery</Link>
          <Link to="/charter" className={location.pathname === '/charter' ? 'active' : ''}>Charter</Link>
          <Link to="/admin/rides" className={location.pathname.startsWith('/admin') ? 'active' : ''}>Admin</Link>
          <Link to="/fleet" className={location.pathname.startsWith('/fleet') ? 'active' : ''}>Fleet</Link>
          <Link to="/terminal" className={location.pathname === '/terminal' ? 'active' : ''}>Terminal</Link>
          {installEvent && (
            <button onClick={() => installEvent.prompt()}>
              <Download size={14} style={{ verticalAlign: 'middle' }} /> Install App
            </button>
          )}
          {user ? (
            <button onClick={logout} title={`Signed in as ${user.fullName} (${user.role})`}>
              {user.fullName.split(' ')[0]} ({user.role}) <LogOut size={13} style={{ verticalAlign: 'middle' }} />
            </button>
          ) : (
            <button onClick={() => setShowAuth(true)} style={{ background: '#00A86B', color: '#fff' }}>Sign In</button>
          )}
        </nav>
      </header>

      {isOffline && (
        <div style={{ background: '#0F2942', color: '#E2E8F0', padding: '0.55rem 1rem', textAlign: 'center', fontSize: '0.84rem' }}>
          <WifiOff size={14} style={{ verticalAlign: 'middle' }} /> You are currently offline. Live ride tracking and booking will resume automatically when connectivity returns.
        </div>
      )}

      {showAuth && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(10,37,64,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: '1rem' }}>
          <div className="nv-card" style={{ width: '100%', maxWidth: 420, display: 'grid', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>{authMode === 'login' ? 'Sign in to Novara Transport' : 'Create Novara Account'}</h3>
              <button className="nv-btn nv-btn-outline" style={{ padding: '0.25rem 0.6rem' }} onClick={() => setShowAuth(false)}>✕</button>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className={`nv-btn ${authMode === 'login' ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ flex: 1, padding: '0.35rem' }} onClick={() => setAuthMode('login')}>Sign In</button>
              <button className={`nv-btn ${authMode === 'register' ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ flex: 1, padding: '0.35rem' }} onClick={() => setAuthMode('register')}>Register</button>
            </div>
            {authError && <div className="nv-banner nv-banner-error" style={{ margin: 0 }}>{authError}</div>}
            {authMode === 'register' && (
              <>
                <div><label className="nv-label">Full Name</label><input className="nv-input" value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
                <div><label className="nv-label">Phone Number</label><input className="nv-input" placeholder="+23480..." value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
              </>
            )}
            <div>
              <label className="nv-label">Email</label>
              <input className="nv-input" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="nv-label">Password</label>
              <input type="password" className="nv-input" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <button className="nv-btn nv-btn-primary" onClick={() => (authMode === 'login' ? login() : register())}>
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
            <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Quick role login (password: <code>novara123</code>):</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button className="nv-btn nv-btn-outline" style={{ fontSize: '0.76rem', padding: '0.35rem 0.6rem' }} onClick={() => login('customer@novara.ng', 'novara123')}>Customer</button>
              <button className="nv-btn nv-btn-outline" style={{ fontSize: '0.76rem', padding: '0.35rem 0.6rem' }} onClick={() => login('admin@novara.ng', 'novara123')}>Admin</button>
              <button className="nv-btn nv-btn-outline" style={{ fontSize: '0.76rem', padding: '0.35rem 0.6rem' }} onClick={() => login('fleet@novara.ng', 'novara123')}>Fleet Partner</button>
              <button className="nv-btn nv-btn-outline" style={{ fontSize: '0.76rem', padding: '0.35rem 0.6rem' }} onClick={() => login('terminal@novara.ng', 'novara123')}>Terminal Ops</button>
            </div>
          </div>
        </div>
      )}

      <main className="nv-container">
        <Routes>
          <Route path="/" element={<HomePage />} />
          {/* Customer Ride-Hailing Routes (Section 65) */}
          <Route path="/ride" element={<RidePage initialTab="book" />} />
          <Route path="/ride/destination" element={<RidePage initialTab="book" />} />
          <Route path="/ride/estimate" element={<RidePage initialTab="book" />} />
          <Route path="/ride/select-vehicle" element={<RidePage initialTab="book" />} />
          <Route path="/ride/searching" element={<RidePage initialTab="active" />} />
          <Route path="/ride/active" element={<RidePage initialTab="active" />} />
          <Route path="/ride/receipt" element={<RidePage initialTab="history" />} />
          <Route path="/ride/rating" element={<RidePage initialTab="active" />} />
          <Route path="/ride/schedule" element={<RidePage initialTab="schedule" />} />
          <Route path="/ride/history" element={<RidePage initialTab="history" />} />
          <Route path="/saved-places" element={<RidePage initialTab="saved" />} />
          <Route path="/shared/:token" element={<SharedRideViewer />} />

          {/* Unified Mobility Routes */}
          <Route path="/intercity" element={<IntercityPage />} />
          <Route path="/airport" element={<AirportPage />} />
          <Route path="/delivery" element={<DeliveryPage />} />
          <Route path="/charter" element={<CharterPage />} />
          <Route path="/terminal" element={<TerminalPortalPage />} />

          {/* Administration Routes (Section 65) */}
          <Route path="/admin" element={<AdminPortal initialTab="rides" />} />
          <Route path="/admin/rides" element={<AdminPortal initialTab="rides" />} />
          <Route path="/admin/live-map" element={<AdminPortal initialTab="live-map" />} />
          <Route path="/admin/dispatch" element={<AdminPortal initialTab="dispatch" />} />
          <Route path="/admin/driver-applications" element={<AdminPortal initialTab="driver-applications" />} />
          <Route path="/admin/ride-pricing" element={<AdminPortal initialTab="ride-pricing" />} />
          <Route path="/admin/ride-categories" element={<AdminPortal initialTab="ride-categories" />} />
          <Route path="/admin/service-zones" element={<AdminPortal initialTab="service-zones" />} />
          <Route path="/admin/commissions" element={<AdminPortal initialTab="commissions" />} />
          <Route path="/admin/payouts" element={<AdminPortal initialTab="payouts" />} />
          <Route path="/admin/fleet-partners" element={<AdminPortal initialTab="fleet-partners" />} />
          <Route path="/admin/incidents" element={<AdminPortal initialTab="incidents" />} />

          {/* Fleet Partner Routes (Section 65) */}
          <Route path="/fleet" element={<FleetPortal />} />
          <Route path="/fleet/vehicles" element={<FleetPortal />} />
          <Route path="/fleet/drivers" element={<FleetPortal />} />
          <Route path="/fleet/earnings" element={<FleetPortal />} />
          <Route path="/fleet/reports" element={<FleetPortal />} />
        </Routes>
      </main>

      <nav className="nv-mobile-bar" aria-label="Mobile Navigation">
        <Link to="/" className={location.pathname === '/' ? 'active' : ''}><Home size={18} />Home</Link>
        <Link to="/ride" className={location.pathname.startsWith('/ride') ? 'active' : ''}><Car size={18} />Ride</Link>
        <Link to="/intercity" className={location.pathname === '/intercity' ? 'active' : ''}><Bus size={18} />Intercity</Link>
        <Link to="/delivery" className={location.pathname === '/delivery' ? 'active' : ''}><Package size={18} />Delivery</Link>
        <Link to="/admin/rides" className={location.pathname.startsWith('/admin') ? 'active' : ''}><LayoutDashboard size={18} />Admin</Link>
      </nav>
    </div>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <Shell />
  </BrowserRouter>
);
