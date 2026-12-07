import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import {
  MapPin,
  Navigation,
  ShieldAlert,
  Star,
  Share2,
  Clock,
  CreditCard,
  Send,
  Bookmark,
  History,
  CheckCircle2,
  AlertTriangle,
  Gift
} from 'lucide-react';
import { api, getStoredUser, getToken, LoyaltySummary } from '../api';
import { formatLabel } from '../format';
import { MapMarker, NovaraMap } from '../components/NovaraMap';

interface Landmark {
  name: string;
  address: string;
  lat: number;
  lng: number;
  isAirport?: boolean;
}

interface FareEstimate {
  estimateId: string;
  categoryCode: string;
  categoryName: string;
  distanceKm: number;
  durationMins: number;
  baseFare: number;
  distanceCharge: number;
  timeCharge: number;
  bookingFee: number;
  additionalStopCharge: number;
  airportSurcharge: number;
  dynamicMultiplier: number;
  dynamicSurcharge: number;
  discount: number;
  totalEstimated: number;
  cancellationFee: number;
  dynamicPricingActive: boolean;
}

interface ActiveRide {
  id: string;
  reference_code: string;
  city: string;
  category_code: string;
  status: string;
  verification_pin: string;
  payment_method: string;
  payment_status: string;
  estimated_fare_ngn: number;
  final_fare_ngn: number | null;
  fare_difference_reason: string | null;
  stops: Array<{ stop_type: string; address: string; lat: number; lng: number }>;
  driver: {
    id: string;
    full_name: string;
    phone: string;
    rating_avg: number;
    make: string;
    model: string;
    color: string;
    plate_number: string;
    last_lat: number | null;
    last_lng: number | null;
    last_location_at: string | null;
    location_stale: number;
  } | null;
  messages: Array<{ id: string; sender_name: string; body: string; created_at: string }>;
}

export const RidePage: React.FC<{
  initialTab?: 'book' | 'active' | 'schedule' | 'history' | 'saved';
  onOpenRegister?: () => void;
}> = ({
  initialTab = 'book',
  onOpenRegister
}) => {
  const [tab, setTab] = useState(initialTab);
  const [city, setCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [nearbyDrivers, setNearbyDrivers] = useState<Array<{ anonId: string; lat: number; lng: number }>>([]);
  const [savedPlaces, setSavedPlaces] = useState<Array<{ id: string; label: string; address: string; city: string; lat: number; lng: number }>>([]);
  const [history, setHistory] = useState<ActiveRide[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltySummary>({
    enrolled: false,
    isGuest: true,
    completedPaidRides: 0,
    stampsInCycle: 0,
    ridesUntilFreeRide: 10,
    freeRideCredits: 0
  });
  const [redeemFreeRide, setRedeemFreeRide] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');

  // Booking form state
  const [pickupAddress, setPickupAddress] = useState('Rayfield, Jos South, Plateau');
  const [pickupLat, setPickupLat] = useState(9.8524);
  const [pickupLng, setPickupLng] = useState(8.9022);
  const [destAddress, setDestAddress] = useState('Ahmadu Bello Way, Terminus, Jos');
  const [destLat, setDestLat] = useState(9.9182);
  const [destLng, setDestLng] = useState(8.8895);
  const [extraStops, setExtraStops] = useState<Array<{ address: string; lat: number; lng: number }>>([]);
  const [lostItemDesc, setLostItemDesc] = useState('');
  const [receiptRide, setReceiptRide] = useState<ActiveRide | null>(null);
  const [pinTarget, setPinTarget] = useState<'pickup' | 'destination'>('destination');
  const [gpsStatus, setGpsStatus] = useState<string>('');

  const [estimates, setEstimates] = useState<FareEstimate[]>([]);
  const [selectedCategory, setSelectedCategory] = useState('economy');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'debit_card' | 'bank_transfer' | 'wallet'>('debit_card');
  const [promoCode, setPromoCode] = useState('');
  const [scheduledFor, setScheduledFor] = useState('2026-12-09T09:00');

  // Active ride state
  const [activeRide, setActiveRide] = useState<ActiveRide | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');
  const [shareLink, setShareLink] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  // Saved place form
  const [newPlaceLabel, setNewPlaceLabel] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadCityData = async (c: 'Jos' | 'Abuja') => {
    try {
      const data = await api<{ drivers: Array<{ anonId: string; lat: number; lng: number }>; landmarks: Landmark[] }>(
        `/api/rides/nearby-drivers?city=${c}`
      );
      setNearbyDrivers(data.drivers);
      setLandmarks(data.landmarks);
      if (data.landmarks.length >= 2) {
        setPickupAddress(data.landmarks[1].address);
        setPickupLat(data.landmarks[1].lat);
        setPickupLng(data.landmarks[1].lng);
        setDestAddress(data.landmarks[0].address);
        setDestLat(data.landmarks[0].lat);
        setDestLng(data.landmarks[0].lng);
      }
    } catch {
      // ignore
    }
  };

  const refreshActiveRide = async () => {
    if (!getToken()) return;
    try {
      const res = await api<{ ride: ActiveRide | null }>('/api/rides/active');
      setActiveRide(res.ride);
    } catch {
      // ignore
    }
  };

  const loadHistoryAndPlaces = async () => {
    try {
      const loy = await api<{ loyalty: LoyaltySummary }>('/api/rides/loyalty');
      setLoyalty(loy.loyalty);
      if (!getToken()) return;
      const [h, p] = await Promise.all([
        api<{ rides: ActiveRide[] }>('/api/rides/history'),
        api<{ places: Array<{ id: string; label: string; address: string; city: string; lat: number; lng: number }> }>('/api/rides/saved-places')
      ]);
      setHistory(h.rides);
      setSavedPlaces(p.places);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadCityData(city);
    refreshActiveRide();
    loadHistoryAndPlaces();
  }, [city]);

  // Realtime Socket.IO listener for active ride location & status updates
  useEffect(() => {
    const token = getToken();
    if (!token || !activeRide?.id) return;
    const socket = io({ auth: { token } });
    socket.emit('ride:join', activeRide.id);

    socket.on('ride:status', () => {
      refreshActiveRide();
    });
    socket.on('ride:location', (loc: { lat: number; lng: number; recordedAt: string }) => {
      setActiveRide((prev) =>
        prev && prev.driver
          ? {
              ...prev,
              driver: { ...prev.driver, last_lat: loc.lat, last_lng: loc.lng, last_location_at: loc.recordedAt, location_stale: 0 }
            }
          : prev
      );
    });
    socket.on('ride:driver_location_stale', () => {
      setActiveRide((prev) => (prev && prev.driver ? { ...prev, driver: { ...prev.driver, location_stale: 1 } } : prev));
    });
    socket.on('ride:message', () => {
      refreshActiveRide();
    });

    return () => {
      socket.emit('ride:leave', activeRide.id);
      socket.disconnect();
    };
  }, [activeRide?.id]);

  const useBrowserLocation = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Geolocation unavailable — enter pickup address or click the map.');
      return;
    }
    setGpsStatus('Locating...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupLat(Number(pos.coords.latitude.toFixed(5)));
        setPickupLng(Number(pos.coords.longitude.toFixed(5)));
        setPickupAddress(`Current GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
        setGpsStatus('Location captured.');
      },
      () => {
        setGpsStatus('Location permission denied — you can enter your pickup manually or select a landmark.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const buildStops = () => [
    { address: pickupAddress, lat: pickupLat, lng: pickupLng, stopType: 'pickup' as const },
    ...extraStops.map((s) => ({ ...s, stopType: 'intermediate' as const })),
    { address: destAddress, lat: destLat, lng: destLng, stopType: 'destination' as const }
  ];

  const fetchEstimates = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await api<{ estimates: FareEstimate[] }>('/api/rides/estimate', {
        method: 'POST',
        body: JSON.stringify({
          city,
          promoCode: promoCode || undefined,
          stops: buildStops()
        })
      });
      setEstimates(res.estimates);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const requestRide = async (isScheduled = false) => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const endpoint = isScheduled ? '/api/rides/schedule' : '/api/rides/request';
      const storedUser = getStoredUser();
      const isGuestBooking = !storedUser || storedUser.isGuest;
      const body = isScheduled
        ? {
            city,
            categoryCode: 'scheduled',
            paymentMethod,
            scheduledFor,
            stops: buildStops(),
            ...(isGuestBooking ? { guestName: guestName || undefined, guestPhone: guestPhone || undefined } : {})
          }
        : {
            city,
            categoryCode: selectedCategory,
            paymentMethod,
            promoCode: promoCode || undefined,
            redeemFreeRide: loyalty.enrolled && loyalty.freeRideCredits > 0 ? redeemFreeRide : false,
            stops: buildStops(),
            ...(isGuestBooking ? { guestName: guestName || undefined, guestPhone: guestPhone || undefined } : {})
          };

      const res = await api<{ ride: ActiveRide; notice?: string; loyalty?: LoyaltySummary }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body)
      });
      if (res.loyalty) setLoyalty(res.loyalty);
      setRedeemFreeRide(false);
      setActiveRide(res.ride);
      setNotice(res.notice || `Ride ${res.ride.reference_code} requested! Searching for nearby approved drivers.`);
      setTab('active');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const cancelActiveRide = async () => {
    if (!activeRide) return;
    if (!window.confirm('Cancel this ride? Applicable cancellation rules will apply if a driver is already en route.')) return;
    try {
      const res = await api<{ cancellationFee: number }>(`/api/rides/${activeRide.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Customer cancelled in app' })
      });
      setNotice(`Ride cancelled. Cancellation fee: ₦${res.cancellationFee}`);
      setActiveRide(null);
      loadHistoryAndPlaces();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const confirmPayment = async () => {
    if (!activeRide) return;
    try {
      const res = await api<{ ride: ActiveRide }>(`/api/rides/${activeRide.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ paymentMethod: activeRide.payment_method, paymentEventId: `web-${activeRide.id}` })
      });
      setActiveRide(res.ride);
      setNotice('Payment verified! Receipt is ready and you can now rate your driver.');
      loadHistoryAndPlaces();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const submitRating = async () => {
    if (!activeRide) return;
    try {
      await api(`/api/rides/${activeRide.id}/rate`, {
        method: 'POST',
        body: JSON.stringify({ stars: ratingStars, categories: ['Punctuality', 'Driving quality'], comment: ratingComment })
      });
      setNotice('Thank you for rating your Novara driver!');
      setActiveRide(null);
      loadHistoryAndPlaces();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const sendMessage = async () => {
    if (!activeRide || !chatInput.trim()) return;
    try {
      await api(`/api/rides/${activeRide.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: chatInput })
      });
      setChatInput('');
      refreshActiveRide();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const shareRide = async () => {
    if (!activeRide) return;
    try {
      const res = await api<{ shareToken: string }>(`/api/rides/${activeRide.id}/share`, { method: 'POST' });
      setShareLink(`${window.location.origin}/shared/${res.shareToken}`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const triggerSos = async () => {
    if (!activeRide) return;
    try {
      await api(`/api/rides/${activeRide.id}/incidents`, {
        method: 'POST',
        body: JSON.stringify({
          incidentType: 'emergency_assistance',
          severity: 'emergency',
          description: `Customer triggered emergency assistance on ride ${activeRide.reference_code}`,
          lat: pickupLat,
          lng: pickupLng
        })
      });
      setNotice('Operations desk alerted with your ride reference and location. For immediate life-threatening emergencies, dial 112.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const saveCurrentPickup = async () => {
    if (!newPlaceLabel.trim()) return;
    try {
      await api('/api/rides/saved-places', {
        method: 'POST',
        body: JSON.stringify({ label: newPlaceLabel, address: pickupAddress, city, lat: pickupLat, lng: pickupLng })
      });
      setNewPlaceLabel('');
      loadHistoryAndPlaces();
      setNotice('Saved place added.');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Build map markers
  const markers: MapMarker[] = [
    ...landmarks.map((l, i) => ({ id: `lm-${i}`, lat: l.lat, lng: l.lng, label: l.name, kind: 'landmark' as const })),
    ...nearbyDrivers.map((d) => ({ id: d.anonId, lat: d.lat, lng: d.lng, label: 'Nearby', kind: 'nearby' as const })),
    { id: 'pickup', lat: pickupLat, lng: pickupLng, label: 'Pickup', kind: 'pickup' },
    { id: 'dest', lat: destLat, lng: destLng, label: 'Destination', kind: 'destination' }
  ];
  if (activeRide?.driver?.last_lat && activeRide?.driver?.last_lng) {
    markers.push({
      id: 'assigned-driver',
      lat: activeRide.driver.last_lat,
      lng: activeRide.driver.last_lng,
      label: activeRide.driver.full_name,
      kind: 'driver',
      stale: activeRide.driver.location_stale === 1
    });
  }

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button className={`nv-btn ${tab === 'book' ? 'nv-btn-navy' : 'nv-btn-outline'}`} onClick={() => setTab('book')}>
            <MapPin size={15} /> Book Ride
          </button>
          <button className={`nv-btn ${tab === 'active' ? 'nv-btn-navy' : 'nv-btn-outline'}`} onClick={() => { setTab('active'); refreshActiveRide(); }}>
            <Navigation size={15} /> Active Ride {activeRide ? `· ${formatLabel(activeRide.status)}` : ''}
          </button>
          <button className={`nv-btn ${tab === 'schedule' ? 'nv-btn-navy' : 'nv-btn-outline'}`} onClick={() => setTab('schedule')}>
            <Clock size={15} /> Schedule
          </button>
          <button className={`nv-btn ${tab === 'history' ? 'nv-btn-navy' : 'nv-btn-outline'}`} onClick={() => { setTab('history'); loadHistoryAndPlaces(); }}>
            <History size={15} /> History
          </button>
          <button className={`nv-btn ${tab === 'saved' ? 'nv-btn-navy' : 'nv-btn-outline'}`} onClick={() => { setTab('saved'); loadHistoryAndPlaces(); }}>
            <Bookmark size={15} /> Saved Places
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span className="nv-label" style={{ margin: 0 }}>City:</span>
          <select className="nv-select" style={{ width: 'auto' }} value={city} onChange={(e) => setCity(e.target.value as 'Jos' | 'Abuja')}>
            <option value="Jos">Jos</option>
            <option value="Abuja">Abuja</option>
          </select>
        </div>
      </div>

      {error && <div className="nv-banner nv-banner-error">{error}</div>}
      {notice && <div className="nv-banner nv-banner-ok">{notice}</div>}

      {/* Novara Rewards 10-for-1 Loyalty Strip */}
      <div
        className="nv-card"
        style={{
          padding: '0.9rem 1.15rem',
          background: loyalty.enrolled ? '#081B2D' : '#F0FDF9',
          color: loyalty.enrolled ? '#fff' : '#081B2D',
          border: loyalty.enrolled ? 'none' : '1px solid #A7F3D0',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <Gift size={19} color={loyalty.enrolled ? '#5CF2BE' : '#00B87C'} />
          {loyalty.enrolled ? (
            <div style={{ fontSize: '0.85rem' }}>
              <strong>Novara Rewards:</strong> {loyalty.stampsInCycle}/10 paid rides in current cycle ({loyalty.ridesUntilFreeRide} more for 1 Free Ride)
              {loyalty.freeRideCredits > 0 && (
                <span className="nv-badge nv-badge-green" style={{ marginLeft: 8 }}>
                  {loyalty.freeRideCredits} Free {loyalty.freeRideCredits === 1 ? 'Ride' : 'Rides'} Ready!
                </span>
              )}
            </div>
          ) : (
            <div style={{ fontSize: '0.85rem' }}>
              <strong>Ride instantly with no signup!</strong> Want <strong>1 Free Ride for every 10 rides</strong>? Register a free Novara Rewards account anytime.
            </div>
          )}
        </div>
        {!loyalty.enrolled && onOpenRegister && (
          <button type="button" className="nv-btn nv-btn-primary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.8rem' }} onClick={onOpenRegister}>
            Join Rewards Free
          </button>
        )}
      </div>

      {(tab === 'book' || tab === 'schedule') && (
        <div className="nv-grid-2">
          <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{tab === 'schedule' ? 'Schedule a Novara Ride' : 'Where to?'}</h2>
              <span className="nv-badge nv-badge-green">
                {nearbyDrivers.length} nearby {nearbyDrivers.length === 1 ? 'driver' : 'drivers'}
              </span>
            </div>

            <div>
              <label className="nv-label">Pickup location</label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
                <button type="button" className="nv-btn nv-btn-outline" onClick={useBrowserLocation}>GPS</button>
              </div>
              {gpsStatus && <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: 4 }}>{gpsStatus}</div>}
            </div>

            <div>
              <label className="nv-label">Destination</label>
              <input className="nv-input" value={destAddress} onChange={(e) => setDestAddress(e.target.value)} />
            </div>

            {/* Multi-stop builder (Section 49) */}
            <div style={{ display: 'grid', gap: '0.4rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="nv-label" style={{ margin: 0 }}>Intermediate Stops ({extraStops.length})</span>
                <button
                  type="button"
                  className="nv-btn nv-btn-outline"
                  style={{ padding: '0.25rem 0.6rem', fontSize: '0.76rem' }}
                  onClick={() =>
                    setExtraStops((prev) => [
                      ...prev,
                      {
                        address: landmarks[2]?.address || `${city} Midpoint Stop`,
                        lat: landmarks[2]?.lat || (pickupLat + destLat) / 2,
                        lng: landmarks[2]?.lng || (pickupLng + destLng) / 2
                      }
                    ])
                  }
                >
                  + Add Stop
                </button>
              </div>
              {extraStops.map((st, idx) => (
                <div key={idx} style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    className="nv-input"
                    value={st.address}
                    onChange={(e) =>
                      setExtraStops((prev) => prev.map((item, i) => (i === idx ? { ...item, address: e.target.value } : item)))
                    }
                  />
                  <button
                    type="button"
                    className="nv-btn nv-btn-outline"
                    style={{ padding: '0.3rem 0.6rem' }}
                    onClick={() => setExtraStops((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>

            <div>
              <label className="nv-label">Quick landmarks in {city} (click to set {pinTarget})</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <button type="button" className={`nv-badge ${pinTarget === 'pickup' ? 'nv-badge-green' : ''}`} style={{ border: 'none', cursor: 'pointer' }} onClick={() => setPinTarget('pickup')}>
                  Set Pickup
                </button>
                <button type="button" className={`nv-badge ${pinTarget === 'destination' ? 'nv-badge-red' : ''}`} style={{ border: 'none', cursor: 'pointer' }} onClick={() => setPinTarget('destination')}>
                  Set Destination
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {landmarks.map((lm) => (
                  <button
                    key={lm.name}
                    type="button"
                    className="nv-btn nv-btn-outline"
                    style={{ padding: '0.32rem 0.6rem', fontSize: '0.78rem' }}
                    onClick={() => {
                      if (pinTarget === 'pickup') {
                        setPickupAddress(lm.address);
                        setPickupLat(lm.lat);
                        setPickupLng(lm.lng);
                      } else {
                        setDestAddress(lm.address);
                        setDestLat(lm.lat);
                        setDestLng(lm.lng);
                      }
                    }}
                  >
                    {lm.name}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label className="nv-label">Payment method</label>
                <select className="nv-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}>
                  <option value="debit_card">Debit Card</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="wallet">Novara Wallet</option>
                </select>
              </div>
              <div>
                <label className="nv-label">Promo code (try NOVARA10)</label>
                <input className="nv-input" placeholder="Optional" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
              </div>
            </div>

            {tab === 'schedule' && (
              <div>
                <label className="nv-label">Pickup date & time (booking request, driver confirmed before pickup)</label>
                <input type="datetime-local" className="nv-input" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
              </div>
            )}

            {!loyalty.enrolled && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', background: '#F8FAFC', padding: '0.75rem', borderRadius: 12, border: '1px solid #E2E8F0' }}>
                <div>
                  <label className="nv-label">Your name (optional guest info)</label>
                  <input className="nv-input" placeholder="e.g. Musa Danjuma" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
                </div>
                <div>
                  <label className="nv-label">Phone (optional, for driver contact)</label>
                  <input className="nv-input" placeholder="+23480..." value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
                </div>
              </div>
            )}

            {loyalty.enrolled && loyalty.freeRideCredits > 0 && tab === 'book' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#ECFDF5', border: '1px solid #00B87C', padding: '0.7rem 0.85rem', borderRadius: 12, fontSize: '0.86rem', fontWeight: 700, color: '#065F46', cursor: 'pointer' }}>
                <input type="checkbox" checked={redeemFreeRide} onChange={(e) => setRedeemFreeRide(e.target.checked)} />
                Redeem 1 Free Loyalty Ride on this trip (Pay ₦0 — {loyalty.freeRideCredits} available)
              </label>
            )}

            <button className="nv-btn nv-btn-navy" onClick={fetchEstimates} disabled={loading}>
              {loading ? 'Calculating...' : 'Calculate Fare Estimates'}
            </button>

            {estimates.length > 0 && (
              <div style={{ display: 'grid', gap: '0.55rem' }}>
                <div className="nv-label">Select Vehicle Category</div>
                {estimates
                  .filter((est) => est.categoryCode !== 'delivery' && (tab === 'schedule' || est.categoryCode !== 'scheduled'))
                  .map((est) => (
                  <button
                    key={est.categoryCode}
                    type="button"
                    onClick={() => setSelectedCategory(est.categoryCode)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.8rem 0.9rem',
                      borderRadius: 12,
                      border: selectedCategory === est.categoryCode ? '2px solid #00B87C' : '1px solid #E2E8F0',
                      background: selectedCategory === est.categoryCode ? '#ECFDF5' : '#fff',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit'
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, color: '#081B2D' }}>{est.categoryName}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                        {est.distanceKm} km · ~{est.durationMins} min
                        {est.dynamicPricingActive ? ` · Surge ${est.dynamicMultiplier}x` : ''}
                        {est.airportSurcharge > 0 ? ` · Incl. ₦${est.airportSurcharge} airport fee` : ''}
                      </div>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#081B2D', textAlign: 'right' }}>
                      {redeemFreeRide && loyalty.enrolled && loyalty.freeRideCredits > 0 ? (
                        <>
                          <span style={{ textDecoration: 'line-through', color: '#94A3B8', fontSize: '0.82rem', marginRight: 6 }}>
                            ₦{est.totalEstimated.toLocaleString()}
                          </span>
                          <span style={{ color: '#047857' }}>FREE (₦0)</span>
                        </>
                      ) : (
                        `₦${est.totalEstimated.toLocaleString()}`
                      )}
                    </div>
                  </button>
                ))}
                <button className="nv-btn nv-btn-primary" onClick={() => requestRide(tab === 'schedule')} disabled={loading}>
                  {tab === 'schedule' ? 'Submit Scheduled Ride Request' : `Request ${formatLabel(selectedCategory)} Ride`}
                </button>
              </div>
            )}
          </div>

          <div className="nv-card" style={{ display: 'grid', gap: '0.75rem', alignContent: 'start' }}>
            <NovaraMap
              city={city}
              markers={markers}
              height={340}
              onSelectPoint={(lat, lng) => {
                if (pinTarget === 'pickup') {
                  setPickupLat(lat);
                  setPickupLng(lng);
                  setPickupAddress(`Pinned Pickup (${lat}, ${lng})`);
                } else {
                  setDestLat(lat);
                  setDestLng(lng);
                  setDestAddress(`Pinned Destination (${lat}, ${lng})`);
                }
              }}
            />
            <div style={{ fontSize: '0.82rem', color: '#64748B' }}>
              Blue dots indicate anonymised nearby available drivers. Exact driver location is only shared after assignment.
            </div>
          </div>
        </div>
      )}

      {tab === 'active' && (
        <div className="nv-card">
          {!activeRide ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem' }}>
              <p style={{ color: '#64748B' }}>You have no active ride right now.</p>
              <button className="nv-btn nv-btn-primary" onClick={() => setTab('book')}>Book a Ride</button>
            </div>
          ) : (
            <div className="nv-grid-2">
              <div style={{ display: 'grid', gap: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Reference {activeRide.reference_code}</div>
                    <h2 style={{ margin: '0.15rem 0 0' }}>
                      {formatLabel(activeRide.status)}
                    </h2>
                  </div>
                  <span className="nv-badge nv-badge-green">{formatLabel(activeRide.category_code)}</span>
                </div>

                <div>
                  <div className="nv-label">Ride Verification PIN (give to driver at pickup)</div>
                  <div className="nv-pin-box">{activeRide.verification_pin.split('').join(' ')}</div>
                </div>

                {activeRide.driver ? (
                  <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 10, border: '1px solid #E2E8F0' }}>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{activeRide.driver.full_name}</div>
                    <div style={{ fontSize: '0.85rem', color: '#475569' }}>
                      {activeRide.driver.color} {activeRide.driver.make} {activeRide.driver.model} · <strong>{activeRide.driver.plate_number}</strong>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: 4 }}>
                      ★ {activeRide.driver.rating_avg} · Phone: {activeRide.driver.phone}
                    </div>
                    {activeRide.driver.location_stale === 1 && (
                      <div className="nv-banner nv-banner-warn" style={{ marginTop: 8, marginBottom: 0 }}>
                        <AlertTriangle size={14} /> Driver location update is stale — awaiting fresh GPS signal.
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="nv-banner nv-banner-warn">
                    Searching for an approved nearby driver in {activeRide.city}...
                  </div>
                )}

                <div style={{ fontSize: '0.88rem' }}>
                  <div><strong>Estimated fare:</strong> ₦{activeRide.estimated_fare_ngn.toLocaleString()} ({formatLabel(activeRide.payment_method)})</div>
                  {activeRide.final_fare_ngn !== null && (
                    <div><strong>Final fare:</strong> ₦{activeRide.final_fare_ngn.toLocaleString()}</div>
                  )}
                  {activeRide.fare_difference_reason && (
                    <div style={{ fontSize: '0.8rem', color: '#0369A1', marginTop: 4 }}>
                      Fare difference note: {activeRide.fare_difference_reason}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {['ride_completed', 'payment_pending'].includes(activeRide.status) && (
                    <button className="nv-btn nv-btn-primary" onClick={confirmPayment}>
                      <CreditCard size={15} /> Confirm & Pay ₦{(activeRide.final_fare_ngn || activeRide.estimated_fare_ngn).toLocaleString()}
                    </button>
                  )}
                  <button className="nv-btn nv-btn-outline" onClick={shareRide}>
                    <Share2 size={15} /> Share Trip
                  </button>
                  <button className="nv-btn nv-btn-danger" onClick={triggerSos}>
                    <ShieldAlert size={15} /> Emergency SOS
                  </button>
                  {['requested', 'searching_for_driver', 'driver_assigned', 'driver_approaching', 'driver_arrived'].includes(activeRide.status) && (
                    <button className="nv-btn nv-btn-outline" onClick={cancelActiveRide}>Cancel Ride</button>
                  )}
                </div>

                {shareLink && (
                  <div style={{ fontSize: '0.8rem', background: '#F1F5F9', padding: '0.5rem', borderRadius: 8 }}>
                    Secure trip share link: <code>{shareLink}</code>
                  </div>
                )}

                {activeRide.status === 'paid' && (
                  <div style={{ background: '#ECFDF5', padding: '1rem', borderRadius: 10, border: '1px solid #A7F3D0' }}>
                    <div style={{ fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <CheckCircle2 size={16} color="#008F5B" /> Ride Paid — Rate Your Driver
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem', marginBottom: '0.5rem' }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" className="nv-btn nv-btn-outline" style={{ padding: '0.3rem 0.6rem', background: n <= ratingStars ? '#E6F9F2' : '#fff', borderColor: n <= ratingStars ? '#00B87C' : '#CBD5E1' }} onClick={() => setRatingStars(n)}>
                          <Star size={14} fill={n <= ratingStars ? '#00B87C' : 'none'} color="#00B87C" /> {n}
                        </button>
                      ))}
                    </div>
                    <input className="nv-input" placeholder="Feedback (optional)" value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} style={{ marginBottom: '0.5rem' }} />
                    <button className="nv-btn nv-btn-primary" onClick={submitRating}>Submit Rating</button>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
                <NovaraMap city={activeRide.city} markers={markers} height={260} />

                <div style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '0.75rem' }}>
                  <div className="nv-label">In-App Trip Messages</div>
                  <div style={{ maxHeight: 140, overflowY: 'auto', display: 'grid', gap: '0.4rem', marginBottom: '0.5rem' }}>
                    {(activeRide.messages || []).length === 0 && <div style={{ fontSize: '0.8rem', color: '#94A3B8' }}>No messages yet.</div>}
                    {(activeRide.messages || []).map((m) => (
                      <div key={m.id} style={{ fontSize: '0.82rem', background: '#F8FAFC', padding: '0.4rem 0.6rem', borderRadius: 8 }}>
                        <strong>{m.sender_name}:</strong> {m.body}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <input className="nv-input" placeholder="Message driver..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
                    <button className="nv-btn nv-btn-navy" onClick={sendMessage}><Send size={14} /></button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Ride History, Receipts & Lost Items</h2>
          {receiptRide && (
            <div style={{ border: '2px solid #0A2540', borderRadius: 12, padding: '1rem', background: '#F8FAFC', display: 'grid', gap: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>Novara Ride Receipt — {receiptRide.reference_code}</strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="nv-btn nv-btn-navy" style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }} onClick={() => window.print()}>Print / Save PDF</button>
                  <button className="nv-btn nv-btn-outline" style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }} onClick={() => setReceiptRide(null)}>Close</button>
                </div>
              </div>
              <div style={{ fontSize: '0.86rem' }}>
                City: {receiptRide.city} · Category: {formatLabel(receiptRide.category_code)} · Payment: {formatLabel(receiptRide.payment_method)} ({formatLabel(receiptRide.payment_status)})
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                Total Fare: ₦{(receiptRide.final_fare_ngn || receiptRide.estimated_fare_ngn).toLocaleString()}
              </div>
              {receiptRide.fare_difference_reason && (
                <div style={{ fontSize: '0.8rem', color: '#0369A1' }}>Fare adjustment: {receiptRide.fare_difference_reason}</div>
              )}
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <input className="nv-input" placeholder="Left an item in the vehicle? Describe it..." value={lostItemDesc} onChange={(e) => setLostItemDesc(e.target.value)} />
                <button
                  className="nv-btn nv-btn-outline"
                  onClick={async () => {
                    if (!lostItemDesc.trim()) return;
                    await api(`/api/rides/${receiptRide.id}/incidents`, {
                      method: 'POST',
                      body: JSON.stringify({ incidentType: 'lost_item', severity: 'low', description: lostItemDesc })
                    });
                    setLostItemDesc('');
                    setNotice('Lost item report submitted to Novara support.');
                  }}
                >
                  Report Lost Item
                </button>
              </div>
            </div>
          )}
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>City / Category</th>
                  <th>Status</th>
                  <th>Fare</th>
                  <th>Payment</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {history.map((r) => (
                  <tr key={r.id}>
                    <td><code>{r.reference_code}</code></td>
                    <td>{r.city} · {formatLabel(r.category_code)}</td>
                    <td><span className="nv-badge">{formatLabel(r.status)}</span></td>
                    <td>₦{(r.final_fare_ngn || r.estimated_fare_ngn).toLocaleString()}</td>
                    <td>{formatLabel(r.payment_method)} ({formatLabel(r.payment_status)})</td>
                    <td>
                      <button className="nv-btn nv-btn-outline" style={{ padding: '0.25rem 0.6rem', fontSize: '0.76rem' }} onClick={() => setReceiptRide(r)}>
                        View Receipt
                      </button>
                    </td>
                  </tr>
                ))}
                {history.length === 0 && (
                  <tr><td colSpan={6} style={{ color: '#64748B' }}>No rides recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Saved Places (Home, Work & Frequent Stops)</h2>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input className="nv-input" placeholder="Label (e.g. Home, Office)" value={newPlaceLabel} onChange={(e) => setNewPlaceLabel(e.target.value)} />
            <button className="nv-btn nv-btn-primary" onClick={saveCurrentPickup}>Save Current Pickup</button>
          </div>
          <div className="nv-grid-3">
            {savedPlaces.map((p) => (
              <div key={p.id} style={{ border: '1px solid #E2E8F0', borderRadius: 10, padding: '0.75rem' }}>
                <div style={{ fontWeight: 700 }}>{p.label}</div>
                <div style={{ fontSize: '0.82rem', color: '#64748B' }}>{p.address} ({p.city})</div>
                <button
                  className="nv-btn nv-btn-outline"
                  style={{ marginTop: 8, padding: '0.3rem 0.6rem', fontSize: '0.78rem' }}
                  onClick={() => {
                    setCity(p.city as 'Jos' | 'Abuja');
                    setPickupAddress(p.address);
                    setPickupLat(p.lat);
                    setPickupLng(p.lng);
                    setTab('book');
                  }}
                >
                  Use as Pickup
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
