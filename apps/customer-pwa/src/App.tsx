import React, { useEffect, useState } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LogOut, WifiOff, Download, Shield, Eye, EyeOff, ArrowLeft, Menu, X, Phone, MessageCircle, ChevronRight } from 'lucide-react';
import { api, AuthUser, clearSession, getStoredUser, setSession } from './api';
import { formatLabel } from './format';
import { HomePage } from './pages/HomePage';
import { RidePage } from './pages/RidePage';
import { AirportPage, CharterPage, DeliveryPage, IntercityPage, TerminalPortalPage } from './pages/MobilityPages';
import { ManageBookingPage } from './pages/ManageBookingPage';
import { HelpPage } from './pages/HelpPage';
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
      <div><strong>Status:</strong> <span className="nv-badge nv-badge-green">{formatLabel(ride.status)}</span></div>
      <div><strong>City / Category:</strong> {String(ride.city)} · {formatLabel(ride.category_code)}</div>
      {ride.driver ? (
        <div><strong>Driver:</strong> {String((ride.driver as Record<string, unknown>).full_name)} · {String((ride.driver as Record<string, unknown>).plate_number)}</div>
      ) : null}
      <div style={{ fontSize: '0.82rem', color: '#64748B' }}>Passenger PIN and payment details are hidden for safety.</div>
    </div>
  );
};

const RoleGate: React.FC<{
  user: AuthUser | null;
  allowed: Array<AuthUser['role']>;
  portalName: string;
  onSignInClick: () => void;
  children: React.ReactNode;
}> = ({ user, allowed, portalName, onSignInClick, children }) => {
  if (!user || !allowed.includes(user.role)) {
    return (
      <div className="nv-card" style={{ maxWidth: 520, margin: '2rem auto', textAlign: 'center', display: 'grid', gap: '0.85rem' }}>
        <div style={{ margin: '0 auto', width: 48, height: 48, borderRadius: 14, background: '#E0F4FA', color: '#0E5A6F', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Shield size={24} />
        </div>
        <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{portalName}</h2>
        <p style={{ margin: 0, color: '#64748B', fontSize: '0.9rem' }}>
          {user
            ? `Your current account (${formatLabel(user.role)}) does not have access to ${portalName}. Switch to an authorized staff or partner account.`
            : `Please sign in with an authorized ${allowed.map(formatLabel).join(' or ')} account to access ${portalName}.`}
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.6rem' }}>
          <button className="nv-btn nv-btn-primary" onClick={onSignInClick}>Sign In / Switch Account</button>
          <Link to="/" className="nv-btn nv-btn-outline">Back to Home</Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
};

const Shell: React.FC = () => {
  const [user, setUser] = useState<AuthUser | null>(getStoredUser());
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredCity, setPreferredCity] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname, location.search, location.hash]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const navigate = useNavigate();

  const handleInstallClick = async () => {
    if (installEvent) {
      await installEvent.prompt();
      setInstallEvent(null);
      return;
    }
    setShowInstallHelp(true);
  };

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    const onSession = () => setUser(getStoredUser());
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('novara:session', onSession);
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('novara:session', onSession);
      window.removeEventListener('beforeinstallprompt', onInstall);
    };
  }, []);

  const login = async (targetEmail = email, targetPass = password, redirectPath?: string) => {
    setAuthError('');
    try {
      const res = await api<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail, password: targetPass })
      });
      setSession(res.token, res.user);
      setUser(res.user);
      setShowAuth(false);
      if (redirectPath) navigate(redirectPath);
    } catch (e) {
      setAuthError((e as Error).message);
    }
  };

  const register = async () => {
    setAuthError('');
    try {
      const res = await api<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone, password, role: 'customer', preferredCity: preferredCity.trim() || 'Jos' })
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
    if (
      location.pathname.startsWith('/admin') ||
      location.pathname.startsWith('/fleet') ||
      location.pathname.startsWith('/terminal')
    ) {
      navigate('/');
    }
  };

  const canSeeAdmin = user?.role === 'admin';
  const canSeeFleet = user?.role === 'fleet_partner' || user?.role === 'admin';
  const canSeeTerminal = user?.role === 'terminal_ops' || user?.role === 'admin';

  const isHome = location.pathname === '/';
  const isShuttleMode = location.pathname === '/intercity' && location.search.includes('trip-jos-bukuru-shuttle-1');
  const activeServiceLabel = (() => {
    if (isShuttleMode) return 'Metro Shuttle (Jos–Bukuru)';
    if (location.pathname.startsWith('/intercity')) return 'Inter-City Travel';
    if (location.pathname.startsWith('/ride')) return 'City Ride';
    if (location.pathname.startsWith('/airport')) return 'Airport Transfer';
    if (location.pathname.startsWith('/charter')) return 'Car Hire & Charter';
    if (location.pathname.startsWith('/delivery')) return 'Logistics & Dispatch';
    if (location.pathname.startsWith('/manage')) return 'Manage Booking';
    if (location.pathname.startsWith('/help')) return 'Help & Terminals';
    if (location.pathname.startsWith('/admin')) return 'Admin Operations';
    if (location.pathname.startsWith('/fleet')) return 'Fleet Portal';
    if (location.pathname.startsWith('/terminal')) return 'Terminal Portal';
    return 'Novara Ride';
  })();

  const isPortal = ['/admin', '/fleet', '/terminal'].some((p) => location.pathname.startsWith(p));

  return (
    <div>
      <div className="nv-infobar">
        <span className="nv-infobar-text">
          <span className="nv-infobar-dot" aria-hidden="true" />
          Jos–Bukuru Metro Shuttle 6:00 AM – 1:00 AM · Jos ⇄ Abuja Express
          <a href="tel:+2349118271561" className="nv-infobar-phone">
            <Phone size={12} /> 09118271561
          </a>
        </span>
        <Link to="/manage" className="nv-infobar-link">Verify / Resume Booking</Link>
      </div>
      <header className={`nv-header${scrolled ? ' is-compact' : ''}`}>
        {isHome ? (
          <Link to="/" className="nv-brand">
            <img
              src="/novara-logo.jpg"
              alt="Novara Ride"
              className="nv-brand-logo"
              style={{
                width: 'auto',
                objectFit: 'contain',
                display: 'block'
              }}
            />
            <span className="nv-brand-word">
              <span className="nv-brand-name">
                NOVARA <em>RIDE</em>
              </span>
              <span className="nv-brand-sub">Global Group · Abuja &amp; Jos</span>
            </span>
          </Link>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '0.44rem 0.85rem',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.1)',
                color: '#FAF7F2',
                fontWeight: 600,
                fontSize: '0.82rem',
                flexShrink: 0
              }}
            >
              <ArrowLeft size={15} /> All Services
            </Link>
            <span style={{ fontWeight: 700, fontSize: '0.96rem', color: '#FAF7F2', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeServiceLabel}
            </span>
          </div>
        )}

        <nav className="nv-nav">
          {isHome && (
            <div className="nv-nav-links">
              <a href="/#routes">Routes</a>
              <a href="/#services">Services</a>
              <a href="/#fleet">Fleet</a>
              <a href="/#terminals">Parks</a>
              <Link to="/help">Help</Link>
              {canSeeAdmin && <Link to="/admin/rides">Admin</Link>}
              {canSeeFleet && <Link to="/fleet">Fleet</Link>}
              {canSeeTerminal && <Link to="/terminal">Terminal</Link>}
            </div>
          )}

          <Link to="/manage" className="nv-header-pill nv-hide-mobile">
            Verify / Resume Booking
          </Link>

          <button type="button" onClick={handleInstallClick} className="nv-header-install nv-hide-mobile" title="Install the Novara app">
            <Download size={14} /> <span>Install App</span>
          </button>

          {user && !user.isGuest ? (
            <button
              onClick={logout}
              className="nv-hide-mobile"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#FAF7F2' }}
              title={`Signed in as ${user.fullName} (${formatLabel(user.role)})`}
            >
              {user.fullName.split(' ')[0]} <LogOut size={13} style={{ verticalAlign: 'middle', marginLeft: 3 }} />
            </button>
          ) : (
            <button
              onClick={() => {
                setAuthMode('login');
                setShowAuth(true);
              }}
              className="nv-hide-mobile"
              style={{ background: 'rgba(255,255,255,0.12)', color: '#FAF7F2', fontWeight: 600 }}
            >
              Sign in
            </button>
          )}

          {location.pathname !== '/intercity' && (
            <a href="/#book" className="nv-header-book">
              Book Now <ChevronRight size={15} />
            </a>
          )}

          <button
            type="button"
            className="nv-menu-toggle"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            aria-controls="nv-mobile-menu"
            onClick={() => setMobileOpen((o) => !o)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </nav>
        {mobileOpen && (
          <div id="nv-mobile-menu" className="nv-mobile-menu nv-reveal-in">
            <nav aria-label="Mobile">
              <a href="/#routes">Routes &amp; Shuttles</a>
              <a href="/#services">Services</a>
              <a href="/#fleet">Fleet</a>
              <a href="/#terminals">Parks</a>
              <Link to="/intercity">Book Jos ⇄ Abuja</Link>
              <Link to="/charter">Charter &amp; Escort</Link>
              <Link to="/manage" className="is-highlight">Verify / Resume Booking</Link>
              <Link to="/help">Help</Link>
              {canSeeAdmin && <Link to="/admin/rides">Admin</Link>}
              {canSeeFleet && <Link to="/fleet">Fleet Portal</Link>}
              {canSeeTerminal && <Link to="/terminal">Terminal</Link>}
            </nav>
            <div className="nv-mobile-menu-actions">
              <button
                type="button"
                className="nv-btn nv-btn-outline"
                onClick={() => {
                  setMobileOpen(false);
                  handleInstallClick();
                }}
              >
                <Download size={15} /> Install App
              </button>
              {user && !user.isGuest ? (
                <button type="button" className="nv-btn nv-btn-outline" onClick={logout}>
                  Sign out ({user.fullName.split(' ')[0]})
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="nv-btn nv-btn-outline"
                    onClick={() => {
                      setAuthMode('login');
                      setShowAuth(true);
                      setMobileOpen(false);
                    }}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    className="nv-btn nv-btn-primary"
                    onClick={() => {
                      setAuthMode('register');
                      setShowAuth(true);
                      setMobileOpen(false);
                    }}
                  >
                    Create Account
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {isOffline && (
        <div style={{ background: '#0F2942', color: '#E2E8F0', padding: '0.55rem 1rem', textAlign: 'center', fontSize: '0.84rem' }}>
          <WifiOff size={14} style={{ verticalAlign: 'middle' }} /> You are currently offline. Live ride tracking and booking will resume automatically when connectivity returns.
        </div>
      )}

      {showAuth && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,16,0.62)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: '1rem', overflowY: 'auto' }}>
          <div className="nv-band-card nv-reveal-in" role="dialog" aria-modal="true" aria-labelledby="nv-auth-title" style={{ width: '100%', maxWidth: 440, maxHeight: 'calc(100vh - 2rem)', overflowY: 'auto' }}>
            <div className="nv-band-card-head">
              <button type="button" className="nv-band-close" aria-label="Close" onClick={() => setShowAuth(false)}>
                <X size={18} />
              </button>
              <span className="nv-band-eyebrow">{authMode === 'login' ? 'Welcome back' : 'Novara Rewards'}</span>
              <h3 id="nv-auth-title" className="nv-band-title">
                {authMode === 'login' ? 'Sign in to Novara Ride' : 'Create your Novara account'}
              </h3>
              <p className="nv-band-text">
                {authMode === 'login'
                  ? 'Access your QR boarding passes, trip history and free-ride progress.'
                  : 'Save your QR boarding passes and earn 1 free ride after every 10 completed trips.'}
              </p>
            </div>
            <div className="nv-band-card-body">
            <div style={{ fontSize: '0.8rem', color: '#6B4310', background: 'rgba(252,211,77,0.22)', padding: '0.55rem 0.75rem', borderRadius: 10 }}>
              No account is required to book a ride. Register free to earn <strong>1 Free Ride for every 10 completed rides</strong>!
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className={`nv-btn ${authMode === 'login' ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ flex: 1, padding: '0.42rem' }} onClick={() => setAuthMode('login')}>Sign In</button>
              <button className={`nv-btn ${authMode === 'register' ? 'nv-btn-navy' : 'nv-btn-outline'}`} style={{ flex: 1, padding: '0.42rem' }} onClick={() => setAuthMode('register')}>Register</button>
            </div>
            {authError && <div className="nv-banner nv-banner-error" style={{ margin: 0 }}>{authError}</div>}
            {authMode === 'register' && (
              <>
                <div><label className="nv-label">Full Name</label><input className="nv-input" value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
                <div><label className="nv-label">Phone Number</label><input className="nv-input" placeholder="+23480..." value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
                <div>
                  <label className="nv-label">Operating City</label>
                  <input
                    className="nv-input"
                    list="novara-cust-cities"
                    placeholder="Enter your city (e.g. Jos-Bukuru Metropolis, Abuja)"
                    value={preferredCity}
                    onChange={(e) => setPreferredCity(e.target.value)}
                  />
                  <datalist id="novara-cust-cities">
                    <option value="Jos-Bukuru Metropolis" />
                    <option value="Jos" />
                    <option value="Bukuru" />
                    <option value="Abuja" />
                  </datalist>
                </div>
              </>
            )}
            <div>
              <label className="nv-label">Email</label>
              <input className="nv-input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="nv-label">Password</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="nv-input"
                  style={{ paddingRight: '2.7rem' }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#5C6B82',
                    cursor: 'pointer',
                    padding: 6,
                    display: 'inline-flex',
                    alignItems: 'center'
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button className="nv-btn nv-btn-primary" style={{ justifyContent: 'center' }} onClick={() => (authMode === 'login' ? login() : register())}>
              {authMode === 'login' ? 'Sign In' : 'Create Account'}
            </button>
            </div>
          </div>
        </div>
      )}

      {showInstallHelp && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,30,61,0.68)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2100, padding: '1rem' }}>
          <div className="nv-card" style={{ width: '100%', maxWidth: 420, display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, color: '#0F1E3D' }}>Install Novara Transport App</h3>
              <button type="button" className="nv-btn nv-btn-outline" style={{ padding: '0.25rem 0.6rem' }} onClick={() => setShowInstallHelp(false)}>✕</button>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: '#5C6B82' }}>
              Save Novara to your home screen for instant 1-tap booking, offline QR tickets, and live trip tracking:
            </p>
            <div style={{ background: '#F4F6FA', borderRadius: 12, padding: '0.8rem', fontSize: '0.83rem', display: 'grid', gap: 6 }}>
              <div><strong>Android (Chrome / Edge):</strong> Tap the browser menu (<strong>⋮</strong>) → <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div>
              <div><strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon (□↑) → <strong>Add to Home Screen</strong> → <strong>Add</strong>.</div>
              <div><strong>Desktop (Chrome / Edge):</strong> Click the <strong>Install icon</strong> in the right side of the address bar.</div>
            </div>
            <button type="button" className="nv-btn nv-btn-primary" onClick={() => setShowInstallHelp(false)}>Got it</button>
          </div>
        </div>
      )}

      <main className={`nv-container${isHome || location.pathname === '/charter' ? ' is-wide' : ''}`} key={user?.isGuest ? 'guest-rider' : user?.id || 'guest'}>
        <Routes>
          <Route path="/" element={<HomePage user={user} onInstallApp={handleInstallClick} />} />
          <Route path="/manage" element={<ManageBookingPage />} />
          <Route path="/help" element={<HelpPage />} />
          <Route
            path="/login"
            element={
              <div className="nv-card" style={{ maxWidth: 440, margin: '1rem auto', display: 'grid', gap: '0.8rem' }}>
                <h2 style={{ margin: 0, color: '#0F1E3D' }}>Join Novara Miles / Sign In</h2>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#5C6B82' }}>
                  No account needed to book seats or rides. Sign in or register to unlock <strong>10 rides = 1 free ride</strong>.
                </p>
                <button className="nv-btn nv-btn-primary" onClick={() => setShowAuth(true)}>Open Sign In / Register</button>
              </div>
            }
          />
          {/* Customer Ride-Hailing Routes (Section 65) */}
          <Route path="/ride" element={<RidePage initialTab="book" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/destination" element={<RidePage initialTab="book" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/estimate" element={<RidePage initialTab="book" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/select-vehicle" element={<RidePage initialTab="book" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/searching" element={<RidePage initialTab="active" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/active" element={<RidePage initialTab="active" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/receipt" element={<RidePage initialTab="history" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/rating" element={<RidePage initialTab="active" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/schedule" element={<RidePage initialTab="schedule" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/ride/history" element={<RidePage initialTab="history" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/saved-places" element={<RidePage initialTab="saved" onOpenRegister={() => { setAuthMode('register'); setShowAuth(true); }} />} />
          <Route path="/shared/:token" element={<SharedRideViewer />} />

          {/* Unified Mobility Routes */}
          <Route path="/intercity" element={<IntercityPage />} />
          <Route path="/airport" element={<AirportPage />} />
          <Route path="/delivery" element={<DeliveryPage />} />
          <Route path="/charter" element={<CharterPage />} />
          <Route
            path="/terminal"
            element={
              <RoleGate user={user} allowed={['terminal_ops', 'admin']} portalName="Terminal Operations Portal" onSignInClick={() => setShowAuth(true)}>
                <TerminalPortalPage />
              </RoleGate>
            }
          />

          {/* Administration Routes (Section 65) */}
          {(['rides', 'live-map', 'dispatch', 'driver-applications', 'ride-pricing', 'ride-categories', 'service-zones', 'commissions', 'payouts', 'fleet-partners', 'incidents'] as const).map((tabId) => (
            <Route
              key={tabId}
              path={`/admin/${tabId}`}
              element={
                <RoleGate user={user} allowed={['admin']} portalName="Novara Administrative Dashboard" onSignInClick={() => setShowAuth(true)}>
                  <AdminPortal initialTab={tabId} />
                </RoleGate>
              }
            />
          ))}
          <Route
            path="/admin"
            element={
              <RoleGate user={user} allowed={['admin']} portalName="Novara Administrative Dashboard" onSignInClick={() => setShowAuth(true)}>
                <AdminPortal initialTab="rides" />
              </RoleGate>
            }
          />

          {/* Fleet Partner Routes (Section 65) */}
          {['/fleet', '/fleet/vehicles', '/fleet/drivers', '/fleet/earnings', '/fleet/reports'].map((p) => (
            <Route
              key={p}
              path={p}
              element={
                <RoleGate user={user} allowed={['fleet_partner', 'admin']} portalName="Novara Fleet Partner Portal" onSignInClick={() => setShowAuth(true)}>
                  <FleetPortal />
                </RoleGate>
              }
            />
          ))}
        </Routes>
      </main>

      <footer className="nv-footer">
        <div className="nv-footer-inner">
          <div className="nv-footer-brand">
            <img src="/novara-logo.jpg" alt="Novara Ride" style={{ height: 40, width: 'auto', display: 'block' }} />
            <div className="nv-footer-eyebrow">Novara Global Group</div>
            <p>
              Jos ⇄ Abuja inter-city seats, the Jos–Bukuru Metro Shuttle, city rides, airport transfers, charter &amp; armed
              escort, and parcels — booked online with QR-verified boarding.
            </p>
          </div>
          <nav aria-label="Footer navigation">
            <div className="nv-footer-heading">Navigation</div>
            <Link to="/intercity">Book Inter-City</Link>
            <Link to="/intercity?trip=trip-jos-bukuru-shuttle-1">Metro Shuttle</Link>
            <Link to="/charter">Charter &amp; Escort</Link>
            <Link to="/manage">Verify / Resume Booking</Link>
            <Link to="/help">Help &amp; Park Locations</Link>
            <a href="/driver-app/">Driver App</a>
          </nav>
          <div>
            <div className="nv-footer-heading">Core services</div>
            <ul className="nv-footer-list">
              <li><Link to="/intercity">Jos ⇄ Abuja (Sienna, 406 &amp; 12-Seater)</Link></li>
              <li><Link to="/intercity?trip=trip-jos-bukuru-shuttle-1">Jos–Bukuru Metro Shuttle (₦200)</Link></li>
              <li><Link to="/ride">City Ride (Jos &amp; Abuja)</Link></li>
              <li><Link to="/airport">Abuja &amp; Jos Airport Transfers</Link></li>
              <li><Link to="/charter">Car Hire, Escort &amp; Leasing</Link></li>
              <li><Link to="/delivery">Parcels &amp; Logistics</Link></li>
            </ul>
          </div>
          <div className="nv-footer-desk">
            <div className="nv-footer-heading">Dispatch desk</div>
            <a href="tel:+2349118271561" className="nv-footer-phone">09118271561</a>
            <a href="tel:+2347066500214" className="nv-footer-phone nv-footer-phone-2">07066500214</a>
            <div className="nv-footer-hubs">Jos Old Airport Park · Abuja Utako Terminal</div>
            <a href="mailto:novaraglobalgrouphq@gmail.com" className="nv-footer-mail">novaraglobalgrouphq@gmail.com</a>
            <a
              href="https://wa.me/2349118271561?text=Hello%20Novara%20Ride%2C%20I%20need%20help%20with%20my%20trip."
              target="_blank"
              rel="noreferrer"
              className="nv-btn nv-btn-primary nv-footer-wa"
            >
              <MessageCircle size={16} /> WhatsApp Dispatch
            </a>
          </div>
        </div>
        <div className="nv-footer-bottom">
          <span>© {new Date().getFullYear()} Novara Global Group · Novara Ride. All rights reserved.</span>
          <span>QR-verified boarding · Jos &amp; Abuja</span>
        </div>
      </footer>

      {!isPortal && (
        <a href="tel:+2349118271561" className="nv-dispatch-pill" aria-label="Call Novara dispatch on 09118271561">
          <span className="nv-dispatch-icon"><Phone size={17} /></span>
          <span className="nv-dispatch-text">
            <span className="nv-dispatch-label">Call Dispatch</span>
            <span className="nv-dispatch-number">09118271561</span>
          </span>
        </a>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <BrowserRouter>
    <Shell />
  </BrowserRouter>
);
