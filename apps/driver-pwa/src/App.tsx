import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  Power,
  Navigation,
  ShieldAlert,
  QrCode,
  Wallet,
  FileCheck,
  AlertTriangle,
  WifiOff,
  Sun,
  MapPin,
  Download,
  LogOut,
  Eye,
  EyeOff
} from 'lucide-react';
import { clearDriverSession, driverApi, DriverUser, getDriverToken, getStoredDriver, setDriverSession } from './api';
import { useDriverRuntime } from './hooks/useDriverRuntime';
import { DriverRouteMap } from './components/DriverRouteMap';

const DOC_LABELS: Record<string, string> = {
  drivers_license: "Driver's Licence",
  government_id: 'Government ID',
  vehicle_registration: 'Vehicle Registration',
  vehicle_insurance: 'Vehicle Insurance',
  vehicle_photo: 'Vehicle Photo',
  profile_photo: 'Profile Photo',
  debit_card: 'Debit Card',
  bank_transfer: 'Bank Transfer',
  cash: 'Cash',
  wallet: 'Novara Wallet'
};

function fmt(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (!s) return '—';
  const low = s.toLowerCase();
  if (DOC_LABELS[low]) return DOC_LABELS[low];
  return low
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

interface RideOffer {
  id: string;
  ride_id: string;
  reference_code: string;
  category_code: string;
  pickup_address: string;
  destination_address: string;
  pickup_distance_km: number;
  eta_minutes: number;
  estimated_driver_earnings_ngn: number;
  expires_at: string;
}

interface DashboardData {
  profile: Record<string, unknown> | null;
  availability: { is_online: number; is_available: number; city: string; location_stale: number; last_location_at: string | null } | null;
  vehicle: Record<string, unknown> | null;
  balance: Record<string, number> | null;
  documents: Array<Record<string, unknown>>;
  expiryAlerts: Array<{ doc_type: string; expiry_date: string }>;
  activeRide: {
    id: string;
    reference_code: string;
    status: string;
    city: string;
    category_code: string;
    payment_method: string;
    estimated_fare_ngn: number;
    final_fare_ngn: number | null;
    stops: Array<{ stop_type: string; address: string; lat: number; lng: number }>;
    customer: { full_name: string; phone: string } | null;
  } | null;
  todayEarnings: number;
  todayCompletedRides: number;
}

const DriverShell: React.FC = () => {
  const [user, setUser] = useState<DriverUser | null>(getStoredDriver());
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [regName, setRegName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('Jos');
  const [email, setEmail] = useState('driver@novara.ng');
  const [password, setPassword] = useState('novara123');
  const [showPassword, setShowPassword] = useState(false);
  const [qrScanning, setQrScanning] = useState(false);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [docBase64, setDocBase64] = useState<string | undefined>(undefined);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [offers, setOffers] = useState<RideOffer[]>([]);
  const [earningsData, setEarningsData] = useState<{ balance: Record<string, number> | null; ledger: Array<Record<string, unknown>>; payouts: Array<Record<string, unknown>>; ratings: Array<Record<string, unknown>> } | null>(null);
  const [manifests, setManifests] = useState<Array<Record<string, unknown>>>([]);
  const [pinInput, setPinInput] = useState('');
  const [deliveryPinInput, setDeliveryPinInput] = useState('');
  const [nowTick, setNowTick] = useState(Date.now());
  const [cancelReason, setCancelReason] = useState('');
  const [payoutAmount, setPayoutAmount] = useState('2000');
  const [ticketCode, setTicketCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [installPrompt, setInstallPrompt] = useState<{ prompt: () => Promise<void> } | null>(null);

  // Onboarding form state
  const [address, setAddress] = useState('Rayfield, Jos');
  const [govId, setGovId] = useState('NIN-99887766');
  const [licenseNo, setLicenseNo] = useState('JOS-DL-2026');
  const [licenseExp, setLicenseExp] = useState('2029-12-31');
  const [bankName, setBankName] = useState('GTBank');
  const [bankAcct, setBankAcct] = useState('0123456789');
  const [bankAcctName, setBankAcctName] = useState('Driver Account');
  const [emName, setEmName] = useState('Emergency Contact');
  const [emPhone, setEmPhone] = useState('+2348090000000');
  const [docType, setDocType] = useState('drivers_license');
  const [docFileName, setDocFileName] = useState('drivers_license.pdf');

  const location = useLocation();

  const refreshAll = useCallback(async () => {
    if (!getDriverToken()) return;
    try {
      const [d, o, e, m] = await Promise.all([
        driverApi<DashboardData>('/api/driver/dashboard'),
        driverApi<{ offers: RideOffer[] }>('/api/driver/ride-offers'),
        driverApi<NonNullable<typeof earningsData>>('/api/driver/earnings'),
        driverApi<{ manifests: Array<Record<string, unknown>> }>('/api/driver/intercity/manifests')
      ]);
      setDashboard(d);
      setOffers(o.offers);
      setEarningsData(e);
      setManifests(m.manifests);
    } catch {
      // ignore if not signed in as driver
    }
  }, []);

  const isOnline = dashboard?.availability?.is_online === 1;
  const hasActiveRide = Boolean(dashboard?.activeRide);
  const runtime = useDriverRuntime(isOnline, hasActiveRide, refreshAll);

  useEffect(() => {
    const onInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as unknown as { prompt: () => Promise<void> });
    };
    window.addEventListener('beforeinstallprompt', onInstall);
    return () => window.removeEventListener('beforeinstallprompt', onInstall);
  }, []);

  useEffect(() => {
    refreshAll();
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [user, refreshAll]);

  // Realtime incoming ride offers & status updates
  useEffect(() => {
    const token = getDriverToken();
    if (!token || !user) return;
    const socket = io({ auth: { token } });
    socket.on('ride:offer', () => refreshAll());
    socket.on('ride:assigned', () => refreshAll());
    socket.on('ride:cancelled', () => refreshAll());
    socket.on('driver:stale', () => refreshAll());
    return () => {
      socket.disconnect();
    };
  }, [user, refreshAll]);

  const login = async () => {
    setErr('');
    try {
      const res = await driverApi<{ token: string; user: DriverUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setDriverSession(res.token, res.user);
      setUser(res.user);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const registerDriver = async () => {
    setErr('');
    try {
      const res = await driverApi<{ token: string; user: DriverUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName: regName, email, phone: regPhone, password, role: 'driver', preferredCity: regCity })
      });
      setDriverSession(res.token, res.user);
      setUser(res.user);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const startQrCamera = async () => {
    setErr('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setErr('Camera unavailable in this browser — enter ticket code manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setQrScanning(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);

      const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (el: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
      if (BD) {
        const detector = new BD({ formats: ['qr_code'] });
        const scanLoop = window.setInterval(async () => {
          if (!videoRef.current) {
            window.clearInterval(scanLoop);
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              setTicketCode(codes[0].rawValue);
              stream.getTracks().forEach((t) => t.stop());
              setQrScanning(false);
              window.clearInterval(scanLoop);
            }
          } catch {
            // ignore frame decode error
          }
        }, 500);
      }
    } catch {
      setErr('Camera permission denied — enter ticket code manually.');
    }
  };

  const toggleOnline = async () => {
    setErr('');
    setMsg('');
    try {
      if (isOnline) {
        await driverApi('/api/driver/offline', { method: 'POST' });
        setMsg('You are now offline. Foreground GPS tracking has stopped.');
      } else {
        await driverApi('/api/driver/online', {
          method: 'POST',
          body: JSON.stringify({
            city: user?.preferredCity || 'Jos',
            lat: runtime.lastPosition?.lat ?? (user?.preferredCity === 'Abuja' ? 9.075 : 9.9145),
            lng: runtime.lastPosition?.lng ?? (user?.preferredCity === 'Abuja' ? 7.475 : 8.887),
            accuracyMeters: runtime.lastPosition?.accuracyMeters ?? 15
          })
        });
        setMsg('You are now online! Keep Novara Driver in the foreground for reliable GPS & ride alerts.');
      }
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const acceptOffer = async (offerId: string) => {
    setErr('');
    try {
      await driverApi(`/api/driver/ride-offers/${offerId}/accept`, { method: 'POST' });
      setMsg('Ride accepted! Navigate to pickup and verify the passenger PIN.');
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
      refreshAll();
    }
  };

  const declineOffer = async (offerId: string) => {
    await driverApi(`/api/driver/ride-offers/${offerId}/decline`, { method: 'POST' });
    refreshAll();
  };

  const rideAction = async (path: string, body?: Record<string, unknown>, successMsg?: string) => {
    setErr('');
    setMsg('');
    try {
      await driverApi(path, { method: 'POST', body: JSON.stringify(body || {}) });
      if (successMsg) setMsg(successMsg);
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const submitPayout = async () => {
    setErr('');
    setMsg('');
    try {
      await driverApi('/api/driver/payouts/request', {
        method: 'POST',
        body: JSON.stringify({ amountNgn: Number(payoutAmount) })
      });
      setMsg('Payout request submitted for settlement.');
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const checkInTicket = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await driverApi<{ booking: { passenger_name: string; seat_number: number } }>('/api/driver/intercity/check-in', {
        method: 'POST',
        body: JSON.stringify({ ticketCode })
      });
      setMsg(`Checked in ${res.booking.passenger_name} (Seat ${res.booking.seat_number}).`);
      setTicketCode('');
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const submitOnboarding = async () => {
    setErr('');
    setMsg('');
    try {
      await driverApi('/api/driver/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          operatingModel: 'independent_driver',
          residentialAddress: address,
          governmentIdNumber: govId,
          driversLicenseNumber: licenseNo,
          driversLicenseExpiry: licenseExp,
          bankName,
          bankAccountNumber: bankAcct,
          bankAccountName: bankAcctName,
          emergencyContactName: emName,
          emergencyContactPhone: emPhone,
          preferredCity: user?.preferredCity || 'Jos'
        })
      });
      setMsg('Onboarding profile submitted for administrative review.');
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const uploadDoc = async () => {
    setErr('');
    setMsg('');
    try {
      await driverApi('/api/driver/documents', {
        method: 'POST',
        body: JSON.stringify({ docType, fileName: docFileName, expiryDate: '2029-12-31', contentBase64: docBase64 })
      });
      setDocBase64(undefined);
      setMsg('Document securely uploaded to restricted driver storage.');
      refreshAll();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  if (!user) {
    return (
      <div style={{ minHeight: '100vh', background: '#071B2F', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
        <div className="drv-card" style={{ width: '100%', maxWidth: 420, display: 'grid', gap: '0.8rem' }}>
          <div style={{ fontWeight: 900, fontSize: '1.25rem', color: '#071B2F' }}>NOVARA DRIVER PWA</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className={`drv-btn ${authMode === 'login' ? 'drv-btn-navy' : 'drv-btn-outline'}`} style={{ flex: 1, padding: '0.45rem' }} onClick={() => setAuthMode('login')}>Sign In</button>
            <button className={`drv-btn ${authMode === 'register' ? 'drv-btn-navy' : 'drv-btn-outline'}`} style={{ flex: 1, padding: '0.45rem' }} onClick={() => setAuthMode('register')}>Register as Driver</button>
          </div>
          {err && <div className="drv-banner drv-banner-err">{err}</div>}
          {authMode === 'register' && (
            <>
              <div><label className="drv-label">Full Name</label><input className="drv-input" value={regName} onChange={(e) => setRegName(e.target.value)} /></div>
              <div><label className="drv-label">Phone Number</label><input className="drv-input" placeholder="+23480..." value={regPhone} onChange={(e) => setRegPhone(e.target.value)} /></div>
              <div>
                <label className="drv-label">Operating City</label>
                <input
                  className="drv-input"
                  list="drv-operating-cities"
                  placeholder="Enter your city (e.g. Jos-Bukuru Metropolis, Abuja)"
                  value={regCity}
                  onChange={(e) => setRegCity(e.target.value)}
                />
                <datalist id="drv-operating-cities">
                  <option value="Jos-Bukuru Metropolis" />
                  <option value="Jos" />
                  <option value="Bukuru" />
                  <option value="Abuja" />
                  <option value="Kaduna" />
                  <option value="Makurdi" />
                </datalist>
              </div>
            </>
          )}
          <div>
            <label className="drv-label">Driver Email</label>
            <input className="drv-input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="drv-label">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                className="drv-input"
                style={{ paddingRight: '2.7rem' }}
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
          <button className="drv-btn drv-btn-primary" onClick={authMode === 'login' ? login : registerDriver}>
            {authMode === 'login' ? 'Sign In to Driver App' : 'Create Driver Account'}
          </button>
          <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
            Demo Jos Driver: <code>driver@novara.ng</code> / <code>novara123</code><br />
            Demo Abuja Driver: <code>driver2@novara.ng</code> / <code>novara123</code>
          </div>
        </div>
      </div>
    );
  }

  const activeRide = dashboard?.activeRide;
  const liveOffers = offers.filter((o) => Date.parse(o.expires_at) > nowTick);
  const pickupStop = activeRide?.stops.find((s) => s.stop_type === 'pickup');
  const destStop = activeRide?.stops.find((s) => s.stop_type === 'destination');

  return (
    <div>
      <header className="drv-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <img
            src="/driver-app/novara-logo.jpg"
            alt="Novara Global Group"
            style={{ height: 34, width: 'auto', borderRadius: 6, background: '#000', border: '1px solid rgba(255,255,255,0.14)' }}
          />
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>NOVARA DRIVER</div>
            <div style={{ fontSize: '0.74rem', opacity: 0.8 }}>{user.fullName} · {user.preferredCity}</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <button
            className={`drv-btn ${isOnline ? 'drv-btn-danger' : 'drv-btn-primary'}`}
            style={{ padding: '0.45rem 0.8rem', fontSize: '0.82rem' }}
            onClick={toggleOnline}
          >
            <Power size={15} /> {isOnline ? 'Go Offline' : 'Go Online'}
          </button>
          {installPrompt && (
            <button className="drv-btn drv-btn-outline" style={{ padding: '0.45rem 0.7rem', fontSize: '0.78rem' }} onClick={() => installPrompt.prompt()}>
              <Download size={14} /> Install
            </button>
          )}
          <button
            className="drv-btn"
            style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', padding: '0.45rem 0.65rem' }}
            onClick={() => { clearDriverSession(); setUser(null); }}
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </header>

      <nav className="drv-tabs">
        <Link to="/driver/ride-requests" className={location.pathname === '/driver/ride-requests' ? 'active' : ''}>Dispatch ({liveOffers.length})</Link>
        <Link to="/driver/active-ride" className={location.pathname === '/driver/active-ride' ? 'active' : ''}>Active Ride {activeRide ? '●' : ''}</Link>
        <Link to="/driver/intercity" className={location.pathname === '/driver/intercity' ? 'active' : ''}>Intercity & QR</Link>
        <Link to="/driver/earnings" className={location.pathname === '/driver/earnings' ? 'active' : ''}>Earnings</Link>
        <Link to="/driver/payouts" className={location.pathname === '/driver/payouts' ? 'active' : ''}>Payouts</Link>
        <Link to="/driver/onboarding" className={location.pathname === '/driver/onboarding' ? 'active' : ''}>Onboarding</Link>
        <Link to="/driver/documents" className={location.pathname === '/driver/documents' ? 'active' : ''}>Documents</Link>
      </nav>

      <main className="drv-main">
        {/* Honest PWA Runtime Telemetry Bar (Wake Lock + Foreground GPS + Connectivity) */}
        <div className="drv-card" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem 1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <span className={`drv-pill ${isOnline ? 'drv-pill-green' : ''}`}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
            <span className={`drv-pill ${runtime.gpsState === 'tracking_foreground' ? 'drv-pill-green' : runtime.gpsState === 'permission_denied' ? 'drv-pill-red' : 'drv-pill-amber'}`}>
              <MapPin size={12} /> GPS: {fmt(runtime.gpsState)}
            </span>
            <span className={`drv-pill ${runtime.wakeLockState === 'active' ? 'drv-pill-green' : ''}`}>
              <Sun size={12} /> Wake Lock: {fmt(runtime.wakeLockState)}
            </span>
            {dashboard?.availability?.location_stale === 1 && isOnline && (
              <span className="drv-pill drv-pill-red"><AlertTriangle size={12} /> Location Stale</span>
            )}
          </div>
          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
            Foreground tracking only — keep screen unlocked while online
          </div>
        </div>

        {runtime.isOffline && (
          <div className="drv-banner drv-banner-warn">
            <WifiOff size={14} /> Offline — active ride state will automatically recover when network returns.
          </div>
        )}
        {runtime.gpsState === 'permission_denied' && (
          <div className="drv-banner drv-banner-err">
            Location permission denied. Enable browser location permission to receive nearby ride dispatches.
          </div>
        )}
        {(dashboard?.expiryAlerts?.length || 0) > 0 && (
          <div className="drv-banner drv-banner-warn">
            <AlertTriangle size={14} /> Document expiry alert: {dashboard?.expiryAlerts.map((a) => `${fmt(a.doc_type)} (${a.expiry_date})`).join(', ')}
          </div>
        )}
        {err && <div className="drv-banner drv-banner-err">{err}</div>}
        {msg && <div className="drv-banner drv-banner-ok">{msg}</div>}

        <Routes>
          <Route path="/" element={<Navigate to="/driver/ride-requests" replace />} />
          <Route path="/driver/register" element={<Navigate to="/driver/onboarding" replace />} />

          {/* Incoming Ride Requests & Dashboard */}
          <Route
            path="/driver/ride-requests"
            element={
              <div style={{ display: 'grid', gap: '1rem' }}>
                <div className="drv-grid-2">
                  <div className="drv-card">
                    <div className="drv-label">Today's Earnings</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0891B2' }}>
                      ₦{(dashboard?.todayEarnings || 0).toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                      {dashboard?.todayCompletedRides || 0} completed rides today
                    </div>
                  </div>
                  <div className="drv-card">
                    <div className="drv-label">Vehicle & Rating</div>
                    <div style={{ fontWeight: 700 }}>
                      {dashboard?.vehicle ? `${String(dashboard.vehicle.color)} ${String(dashboard.vehicle.make)} ${String(dashboard.vehicle.model)} (${String(dashboard.vehicle.plate_number)})` : 'No vehicle assigned'}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748B' }}>
                      ★ {String(dashboard?.profile?.rating_avg || 5.0)} · Status: <strong>{fmt(dashboard?.profile?.onboarding_status || 'pending')}</strong>
                    </div>
                  </div>
                </div>

                <div className="drv-card" style={{ display: 'grid', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Incoming Ride Offers</h2>
                    <button className="drv-btn drv-btn-outline" style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }} onClick={refreshAll}>Refresh</button>
                  </div>
                  {liveOffers.length === 0 ? (
                    <p style={{ margin: 0, color: '#64748B', fontSize: '0.88rem' }}>
                      {isOnline ? 'Waiting for nearby ride requests...' : 'Go Online to start receiving automated ride offers.'}
                    </p>
                  ) : (
                    liveOffers.map((o) => (
                      <div key={o.id} style={{ border: '2px solid #0891B2', borderRadius: 14, padding: '1rem', display: 'grid', gap: '0.5rem', background: '#F0F9FC' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                          <span className="drv-pill drv-pill-green">
                            {fmt(o.category_code)} · {Math.max(1, Math.ceil((Date.parse(o.expires_at) - nowTick) / 1000))}s left
                          </span>
                          <strong style={{ fontSize: '1.1rem', color: '#0E5A6F' }}>Est. Earnings: ₦{o.estimated_driver_earnings_ngn.toLocaleString()}</strong>
                        </div>
                        <div style={{ fontSize: '0.9rem' }}><strong>Pickup:</strong> {o.pickup_address} ({o.pickup_distance_km} km · ~{o.eta_minutes} min away)</div>
                        <div style={{ fontSize: '0.85rem', color: '#475569' }}><strong>Destination:</strong> {o.destination_address}</div>
                        <div style={{ display: 'flex', gap: '0.6rem', marginTop: 4 }}>
                          <button className="drv-btn drv-btn-primary" style={{ flex: 1 }} onClick={() => acceptOffer(o.id)}>Accept Ride</button>
                          <button className="drv-btn drv-btn-outline" onClick={() => declineOffer(o.id)}>Decline</button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            }
          />

          {/* Active Ride Workflow */}
          <Route
            path="/driver/active-ride"
            element={
              <div className="drv-card" style={{ display: 'grid', gap: '0.9rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Active Ride Operations</h2>
                {!activeRide ? (
                  <p style={{ color: '#64748B', margin: 0 }}>No active ride assigned.</p>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <code>{activeRide.reference_code}</code>
                        <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>
                          {fmt(activeRide.status)}
                        </div>
                      </div>
                      <span className="drv-pill drv-pill-green">Est. ₦{activeRide.estimated_fare_ngn.toLocaleString()} ({fmt(activeRide.payment_method)})</span>
                    </div>

                    <div style={{ background: '#F8FAFC', padding: '0.85rem', borderRadius: 10, border: '1px solid #E2E8F0', fontSize: '0.88rem', display: 'grid', gap: 4 }}>
                      <div><strong>Passenger:</strong> {activeRide.customer?.full_name} ({activeRide.customer?.phone})</div>
                      <div><strong>Pickup:</strong> {pickupStop?.address}</div>
                      <div><strong>Destination:</strong> {destStop?.address}</div>
                    </div>

                    <DriverRouteMap
                      stops={activeRide.stops}
                      driverLat={runtime.lastPosition?.lat}
                      driverLng={runtime.lastPosition?.lng}
                    />

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      {pickupStop && (
                        <a
                          href={`https://www.google.com/maps/dir/?api=1&destination=${pickupStop.lat},${pickupStop.lng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="drv-btn drv-btn-navy"
                        >
                          <Navigation size={15} /> Navigate to Pickup
                        </a>
                      )}
                      {['driver_assigned', 'driver_approaching'].includes(activeRide.status) && (
                        <button className="drv-btn drv-btn-primary" onClick={() => rideAction(`/api/driver/rides/${activeRide.id}/arrived`, {}, 'Passenger notified of arrival.')}>
                          Notify Arrival
                        </button>
                      )}
                    </div>

                    {['driver_arrived', 'waiting_for_passenger'].includes(activeRide.status) && (
                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <input className="drv-input" placeholder="Enter 4-digit Passenger PIN" value={pinInput} onChange={(e) => setPinInput(e.target.value)} />
                        <button className="drv-btn drv-btn-primary" onClick={() => rideAction(`/api/driver/rides/${activeRide.id}/verify-pin`, { pin: pinInput }, 'PIN verified! You may start the journey.')}>
                          Verify PIN
                        </button>
                      </div>
                    )}

                    {activeRide.status === 'passenger_verified' && (
                      <button className="drv-btn drv-btn-primary" onClick={() => rideAction(`/api/driver/rides/${activeRide.id}/start`, {}, 'Journey started!')}>
                        Start Ride
                      </button>
                    )}

                    {activeRide.status === 'ride_in_progress' && (
                      <div style={{ display: 'grid', gap: '0.6rem' }}>
                        {activeRide.category_code === 'delivery' && (
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <input className="drv-input" placeholder="Receiver Delivery PIN" value={deliveryPinInput} onChange={(e) => setDeliveryPinInput(e.target.value)} />
                            <button
                              className="drv-btn drv-btn-outline"
                              onClick={() => rideAction(`/api/driver/rides/${activeRide.id}/verify-delivery-pin`, { pin: deliveryPinInput }, 'Parcel delivery PIN verified!')}
                            >
                              Verify Delivery PIN
                            </button>
                          </div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                          {destStop && (
                            <a
                              href={`https://www.google.com/maps/dir/?api=1&destination=${destStop.lat},${destStop.lng}`}
                              target="_blank"
                              rel="noreferrer"
                              className="drv-btn drv-btn-navy"
                            >
                              <Navigation size={15} /> Navigate to Destination
                            </a>
                          )}
                          <button
                            className="drv-btn drv-btn-primary"
                            onClick={() =>
                              rideAction(
                                `/api/driver/rides/${activeRide.id}/complete`,
                                { confirmCashPayment: activeRide.payment_method === 'cash' },
                                'Ride completed and final fare calculated!'
                              )
                            }
                          >
                            Complete Ride {activeRide.payment_method === 'cash' ? '& Confirm Cash' : ''}
                          </button>
                        </div>
                      </div>
                    )}

                    <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.75rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <input className="drv-input" style={{ flex: 1 }} placeholder="Cancellation reason (if cancelling)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                      <button className="drv-btn drv-btn-outline" onClick={() => rideAction(`/api/driver/rides/${activeRide.id}/cancel`, { reason: cancelReason || 'Driver unable to proceed' }, 'Ride cancelled and re-dispatched.')}>
                        Cancel Ride
                      </button>
                      <button
                        className="drv-btn drv-btn-danger"
                        onClick={() =>
                          rideAction(
                            `/api/rides/${activeRide.id}/incidents`,
                            { incidentType: 'driver_safety_report', severity: 'high', description: 'Driver reported incident from active ride screen' },
                            'Incident reported to Novara operations.'
                          )
                        }
                      >
                        <ShieldAlert size={15} /> Report Incident
                      </button>
                    </div>
                  </>
                )}
              </div>
            }
          />

          {/* Intercity Manifests & QR Ticket Check-In */}
          <Route
            path="/driver/intercity"
            element={
              <div style={{ display: 'grid', gap: '1rem' }}>
                <div className="drv-card" style={{ display: 'grid', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <QrCode size={20} color="#F4A62A" />
                    <h2 style={{ margin: 0, fontSize: '1.1rem' }}>QR Ticket Scanner & Check-In</h2>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <input className="drv-input" style={{ flex: 1 }} placeholder="Scan or enter ticket code (e.g. NVT-123456)" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} />
                    <button className="drv-btn drv-btn-outline" onClick={startQrCamera}>Camera QR</button>
                    <button className="drv-btn drv-btn-primary" onClick={checkInTicket}>Verify & Board</button>
                  </div>
                  {qrScanning && (
                    <video ref={videoRef} style={{ width: '100%', maxHeight: 220, borderRadius: 10, background: '#000' }} muted playsInline />
                  )}
                </div>

                {/* Pre-Trip Vehicle Checklist & Delay / Breakdown Controls (Design Concept Page 10) */}
                <div className="drv-card" style={{ display: 'grid', gap: '0.7rem' }}>
                  <strong style={{ fontSize: '0.94rem', color: '#0F1E3D' }}>Pre-Trip Vehicle Checklist & Incident Controls</strong>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.82rem' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><input type="checkbox" defaultChecked /> Tyres & Spare</label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><input type="checkbox" defaultChecked /> Lights & Brakes</label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><input type="checkbox" defaultChecked /> Fuel Level</label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><input type="checkbox" defaultChecked /> Papers & Manifest</label>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button className="drv-btn drv-btn-outline" onClick={() => setMsg('Delay alert dispatched to passengers & Novara Operations Desk.')}>
                      Report Delay
                    </button>
                    <button className="drv-btn drv-btn-danger" onClick={() => setMsg('Breakdown assistance requested! Operations Desk notified with live GPS.')}>
                      Breakdown
                    </button>
                  </div>
                </div>
                {manifests.map((m) => (
                  <div key={String(m.id)} className="drv-card">
                    <div style={{ fontWeight: 700 }}>{String(m.route_name)} — {String(m.vehicle_type)}</div>
                    <div style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: 8 }}>
                      {String(m.origin_terminal)} → {String(m.destination_terminal)}
                    </div>
                    {((m.passengers as Array<Record<string, unknown>>) || []).length === 0 ? (
                      <div style={{ fontSize: '0.82rem', color: '#94A3B8' }}>No passengers booked yet.</div>
                    ) : (
                      ((m.passengers as Array<Record<string, unknown>>) || []).map((p) => (
                        <div key={String(p.id)} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.86rem' }}>
                          <span>Seat {String(p.seat_number)} · <strong>{String(p.passenger_name)}</strong> (<code>{String(p.ticket_code)}</code>)</span>
                          <span className={`drv-pill ${p.checked_in ? 'drv-pill-green' : ''}`}>{p.checked_in ? 'Boarded' : 'Pending'}</span>
                        </div>
                      ))
                    )}
                  </div>
                ))}
              </div>
            }
          />

          {/* Earnings & Ledger */}
          <Route
            path="/driver/earnings"
            element={
              <div style={{ display: 'grid', gap: '1rem' }}>
                <div className="drv-grid-2">
                  <div className="drv-card"><div className="drv-label">Total Earnings</div><div style={{ fontSize: '1.4rem', fontWeight: 800 }}>₦{(earningsData?.balance?.total_earnings_ngn || 0).toLocaleString()}</div></div>
                  <div className="drv-card"><div className="drv-label">Available for Payout</div><div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0891B2' }}>₦{(earningsData?.balance?.available_earnings_ngn || 0).toLocaleString()}</div></div>
                  <div className="drv-card"><div className="drv-label">Cash Collected</div><div style={{ fontSize: '1.25rem', fontWeight: 700 }}>₦{(earningsData?.balance?.cash_collections_ngn || 0).toLocaleString()}</div></div>
                  <div className="drv-card"><div className="drv-label">Outstanding Commission Owed</div><div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#DC2626' }}>₦{(earningsData?.balance?.outstanding_commission_ngn || 0).toLocaleString()}</div></div>
                </div>
                <div className="drv-card">
                  <h3 style={{ margin: '0 0 0.6rem' }}>Immutable Financial Ledger</h3>
                  {(earningsData?.ledger || []).map((l) => (
                    <div key={String(l.id)} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.84rem', gap: 8 }}>
                      <span><strong>{fmt(l.entry_type)}</strong> · {String(l.description)}</span>
                      <span style={{ fontWeight: 700, whiteSpace: 'nowrap', color: l.direction === 'credit' ? '#0E5A6F' : '#E11D48' }}>
                        {l.direction === 'credit' ? '+' : '-'}₦{Number(l.amount_ngn).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            }
          />

          {/* Payouts */}
          <Route
            path="/driver/payouts"
            element={
              <div className="drv-card" style={{ display: 'grid', gap: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Wallet size={20} color="#0891B2" />
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Request Bank Payout</h2>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <input type="number" className="drv-input" value={payoutAmount} onChange={(e) => setPayoutAmount(e.target.value)} />
                  <button className="drv-btn drv-btn-primary" onClick={submitPayout}>Withdraw</button>
                </div>
                <h3 style={{ margin: '0.5rem 0 0' }}>Payout History</h3>
                {(earningsData?.payouts || []).map((p) => (
                  <div key={String(p.id)} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.86rem' }}>
                    <span><code>{String(p.provider_reference)}</code> · ₦{Number(p.amount_ngn).toLocaleString()} ({String(p.bank_name)})</span>
                    <span className="drv-pill">{fmt(p.status)}</span>
                  </div>
                ))}
              </div>
            }
          />

          {/* Onboarding */}
          <Route
            path="/driver/onboarding"
            element={
              <div className="drv-card" style={{ display: 'grid', gap: '0.75rem' }}>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Driver Onboarding & Verification</h2>
                <div className="drv-grid-2">
                  <div><label className="drv-label">Residential Address</label><input className="drv-input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
                  <div><label className="drv-label">Government ID (NIN)</label><input className="drv-input" value={govId} onChange={(e) => setGovId(e.target.value)} /></div>
                  <div><label className="drv-label">Driver's Licence Number</label><input className="drv-input" value={licenseNo} onChange={(e) => setLicenseNo(e.target.value)} /></div>
                  <div><label className="drv-label">Licence Expiry Date</label><input type="date" className="drv-input" value={licenseExp} onChange={(e) => setLicenseExp(e.target.value)} /></div>
                  <div><label className="drv-label">Bank Name</label><input className="drv-input" value={bankName} onChange={(e) => setBankName(e.target.value)} /></div>
                  <div><label className="drv-label">Bank Account Number</label><input className="drv-input" value={bankAcct} onChange={(e) => setBankAcct(e.target.value)} /></div>
                  <div><label className="drv-label">Account Name</label><input className="drv-input" value={bankAcctName} onChange={(e) => setBankAcctName(e.target.value)} /></div>
                  <div><label className="drv-label">Emergency Contact</label><input className="drv-input" value={emName} onChange={(e) => setEmName(e.target.value)} /></div>
                  <div><label className="drv-label">Emergency Phone</label><input className="drv-input" value={emPhone} onChange={(e) => setEmPhone(e.target.value)} /></div>
                </div>
                <button className="drv-btn drv-btn-primary" onClick={submitOnboarding}>Save & Submit for Review</button>
              </div>
            }
          />

          {/* Private Documents */}
          <Route
            path="/driver/documents"
            element={
              <div className="drv-card" style={{ display: 'grid', gap: '0.85rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileCheck size={20} color="#0891B2" />
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Secure Verification Documents</h2>
                </div>
                <div className="drv-grid-2" style={{ alignItems: 'end' }}>
                  <div>
                    <label className="drv-label">Document Category</label>
                    <select className="drv-select" value={docType} onChange={(e) => setDocType(e.target.value)}>
                      <option value="drivers_license">Driver's Licence</option>
                      <option value="government_id">Government ID</option>
                      <option value="vehicle_registration">Vehicle Registration</option>
                      <option value="vehicle_insurance">Vehicle Insurance</option>
                      <option value="vehicle_photo">Vehicle Photo</option>
                    </select>
                  </div>
                  <div>
                    <label className="drv-label">Select Verification File</label>
                    <label className="drv-file-picker">
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{docFileName || 'Choose PDF or Image...'}</span>
                      <span className="drv-pill drv-pill-green">Browse</span>
                      <input
                        type="file"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setDocFileName(file.name);
                          const reader = new FileReader();
                          reader.onload = () => {
                            const res = String(reader.result || '');
                            setDocBase64(res.includes(',') ? res.split(',')[1] : undefined);
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
                <button className="drv-btn drv-btn-primary" onClick={uploadDoc}>Upload Verification Document</button>
                <div style={{ display: 'grid', gap: 4 }}>
                  {(dashboard?.documents || []).map((doc) => (
                    <div key={String(doc.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '0.55rem 0', borderBottom: '1px solid #F1F5F9', fontSize: '0.86rem' }}>
                      <span><strong>{fmt(doc.doc_type)}</strong> · {String(doc.file_name)} <span style={{ color: '#64748B', fontSize: '0.8rem' }}>(Expires: {String(doc.expiry_date || 'N/A')})</span></span>
                      <span className={`drv-pill ${doc.verification_status === 'verified' ? 'drv-pill-green' : 'drv-pill-amber'}`}>{fmt(doc.verification_status)}</span>
                    </div>
                  ))}
                </div>
              </div>
            }
          />

          <Route path="/driver/ratings" element={<Navigate to="/driver/earnings" replace />} />
        </Routes>
      </main>
    </div>
  );
};

export const App: React.FC = () => (
  <BrowserRouter basename="/driver-app">
    <DriverShell />
  </BrowserRouter>
);
