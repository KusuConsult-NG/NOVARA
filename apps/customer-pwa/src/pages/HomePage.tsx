import React, { useEffect, useRef, useState } from 'react';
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
  ChevronDown,
  Check,
  Clock,
  MapPin,
  Phone,
  Star
} from 'lucide-react';
import { AuthUser } from '../api';
import { TERMINAL_COORDS, DOORSTEP_RATE_PER_KM, calcRoadKm, matchStreetToPostal, suggestAreas } from '../postalCodes';
import { ROUTE_CARDS, TERMINALS, VEHICLE_CLASSES, VehicleKey, NetworkCity } from '../network';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'airport' | 'car_hire' | 'logistics';

const SERVICE_TILES: Array<{
  id: ServiceCategory;
  label: string;
  desc: string;
  price: string;
  tint: string;
  accent: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'intercity',
    label: 'Inter-City',
    desc: 'Jos ⇄ Abuja daily departures',
    price: '',
    tint: '#FDF1E6',
    accent: '#B45309',
    icon: <BusFront size={24} strokeWidth={1.8} />
  },
  {
    id: 'shuttle',
    label: 'Metro Shuttle',
    desc: 'Jos–Bukuru 7-seater shuttle',
    price: '₦200 / drop',
    tint: '#F3EFE6',
    accent: '#44403C',
    icon: <Bus size={24} strokeWidth={1.8} />
  },
  {
    id: 'city_ride',
    label: 'City Ride',
    desc: 'On-demand local rides (Jos & Abuja)',
    price: 'Instant pickup',
    tint: '#FBF0E4',
    accent: '#9A4D12',
    icon: <CarFront size={24} strokeWidth={1.8} />
  },
  {
    id: 'airport',
    label: 'Airport',
    desc: 'Jos (JOS) & Abuja (ABV)',
    price: 'Pickup & drop-off',
    tint: '#EFEBE4',
    accent: '#292524',
    icon: <Plane size={24} strokeWidth={1.8} />
  },
  {
    id: 'car_hire',
    label: 'Charter & Escort',
    desc: 'Car hire, armed escort & corporate leasing',
    price: 'Full vehicle',
    tint: '#FDF1E6',
    accent: '#B45309',
    icon: <KeyRound size={23} strokeWidth={1.8} />
  },
  {
    id: 'logistics',
    label: 'Logistics',
    desc: 'Parcels, dispatch bikes & cargo',
    price: 'Same-day',
    tint: '#F3EFE6',
    accent: '#44403C',
    icon: <Truck size={24} strokeWidth={1.8} />
  }
];

type FleetRow = Array<'DRV' | 'GAP' | number>;

/** Simple cabin preview rows for the fleet showroom, by passenger seat count. */
function fleetRows(seats: number): FleetRow[] {
  switch (seats) {
    case 3:
      return [['DRV', 'GAP', 1], [2, 'GAP', 3]];
    case 4:
      return [['DRV', 'GAP', 1], [2, 3, 4]];
    case 5:
      return [['DRV', 'GAP', 1], [2, 'GAP', 3], [4, 'GAP', 5]];
    case 7:
      return [['DRV', 'GAP', 1], [2, 3, 4], [5, 6, 7]];
    case 12:
      return [['DRV', 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11, 12]];
    case 14:
      return [['DRV', 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14]];
    case 24:
      return [
        ['DRV', 'GAP', 'GAP', 'GAP', 'GAP'],
        ...Array.from({ length: 6 }, (_, r): FleetRow => [r * 4 + 1, r * 4 + 2, 'GAP', r * 4 + 3, r * 4 + 4])
      ];
    default: {
      const rows: FleetRow[] = [['DRV', 'GAP', 1]];
      for (let n = 2; n <= seats; n += 3) rows.push([n, n + 1, n + 2].filter((x) => x <= seats));
      return rows;
    }
  }
}

// Classes with no scheduled seat departures: offered as full-vehicle charters only
const CHARTER_ONLY: VehicleKey[] = ['gwagon', 'prestige', 'bus14', 'coaster'];

const stagger = (i: number) => ({ ['--nv-i' as string]: i % 4 }) as React.CSSProperties;

// Eases [data-reveal] elements in as they scroll into view (novararide.ng-style reveal).
function useScrollReveal(rootRef: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    const watch = () => root.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((el) => observer.observe(el));
    watch();
    root.classList.add('nv-reveal-ready');
    const mutations = new MutationObserver(watch);
    mutations.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  }, [rootRef]);
}

const FLEET_BOOK_URL: Record<VehicleKey, string> = {
  shuttle: '/intercity?scope=within&from=Jos&vehicle=shuttle',
  peugeot406: '/intercity?from=Jos&vehicle=peugeot406',
  sienna: '/intercity?from=Jos&vehicle=sienna',
  gwagon: '/charter?vehicle=gwagon',
  prestige: '/charter?vehicle=prestige',
  bus12: '/intercity?from=Jos&vehicle=bus12',
  bus14: '/charter?vehicle=bus14',
  coaster: '/charter?vehicle=coaster'
};

const INTERSTATE_DESTINATIONS: Record<'Jos' | 'Abuja', NetworkCity[]> = {
  Jos: ['Abuja'],
  Abuja: ['Jos']
};

const CHARTER_SERVICES: Array<{ id: string; label: string }> = [
  { id: 'car_hire', label: 'Car rental with driver' },
  { id: 'airport_pickup', label: 'Airport pickup / VIP transfer' },
  { id: 'armed_escort', label: 'Armed / trained security escort' },
  { id: 'corporate_leasing', label: 'Corporate & long-term leasing' },
  { id: 'logistics_dispatch', label: 'Logistics & dispatch vehicle' }
];

const TICKER_ITEMS = [
  'Jos ⇄ Abuja · Sienna · 406 · 12-Seater',
  'Jos–Bukuru Metro Shuttle · ₦200',
  'Abuja & Jos Airport Pickup',
  'City Ride Doorstep Pickup',
  'Armed / Trained Escort',
  'Car Hire & Corporate Leasing',
  'Parcels & Logistics',
  'Call 09118271561'
];

const SERVICE_CARDS: Array<{ eyebrow: string; title: string; desc: string; cta: string; to: string }> = [
  {
    eyebrow: 'City shuttles',
    title: 'Jos City Shuttle, Pickup to Park & Drop-Off',
    desc: 'Ride the ₦200 Jos ⇄ Bukuru Metro Shuttle between Terminus and Bukuru Express, or book a doorstep pickup to the park.',
    cta: 'Book a city shuttle',
    to: '/intercity?scope=within&from=Jos'
  },
  {
    eyebrow: 'Flagship corridor',
    title: 'Jos ⇄ Abuja Express',
    desc: 'Toyota Sienna, Peugeot 406 or 12-seater bus between Old Airport Park and Utako — exact seat selection and QR terminal check-in.',
    cta: 'View departures',
    to: '/intercity?from=Jos&to=Abuja'
  },
  {
    eyebrow: 'Arrivals & departures',
    title: 'Airport Pickup',
    desc: "Meet-and-greet transfers at Nnamdi Azikiwe Int'l Airport Abuja and Yakubu Gowon Airport Jos.",
    cta: 'Book airport transfer',
    to: '/airport'
  },
  {
    eyebrow: 'Security mobility',
    title: 'Armed / Trained Escort',
    desc: 'Coordinated VIP convoy movement with vetted drivers and trained or armed security escort on request.',
    cta: 'Request escort',
    to: '/charter?service=armed_escort&vehicle=gwagon'
  },
  {
    eyebrow: 'Business & fleet',
    title: 'Car Rentals & Corporate Leasing',
    desc: 'Chauffeur-driven daily rentals and long-term fleet leasing for NGOs, firms and executives.',
    cta: 'Get a leasing quote',
    to: '/charter?service=corporate_leasing'
  },
  {
    eyebrow: 'Cargo & convenience',
    title: 'Logistics, Dispatch & Offline Booking',
    desc: 'Same-day Abuja–Jos parcel dispatch, plus walk-in terminal bookings on the same QR platform.',
    cta: 'Send a parcel',
    to: '/delivery'
  }
];

const RIDER_STORIES = [
  {
    quote: 'Booked my 6:30 AM Sienna seat from Old Airport Park, added City Ride pickup from Rayfield, and paid once on Paystack. Smooth from doorstep to Utako.',
    author: 'Chidinma O.',
    meta: 'Jos → Abuja · Toyota Sienna'
  },
  {
    quote: 'The ₦200 Jos–Bukuru shuttle saves me every morning. QR ticket scans in two seconds with no argument.',
    author: 'Danjuma G.',
    meta: 'Terminus ↔ Bukuru · Metro Shuttle'
  },
  {
    quote: 'Clean Peugeot 406, punctual departure, and zero hassle booking without creating an account first.',
    author: 'Ibrahim S.',
    meta: 'Abuja → Jos · Peugeot 406'
  }
];

const FAQ_ITEMS = [
  {
    q: 'Can I book rides within Jos or Abuja, or only interstate trips?',
    a: 'Both. Use Metro Shuttle for the Jos ⇄ Bukuru shuttle, City Ride or Airport for on-demand trips — or Inter-City for Jos ⇄ Abuja.'
  },
  {
    q: 'Can I pick my exact seat as soon as I search?',
    a: 'Yes. The live cabin seat map opens next to the departure times and matches the layout of that vehicle — Sienna, Peugeot 406, shuttle or 12-seater bus.'
  },
  {
    q: 'How do I get my QR boarding pass and receipt?',
    a: 'Right after checkout your booking reference and scannable QR pass appear on screen. You can retrieve them anytime under Verify / Resume Booking with your reference and phone number.'
  },
  {
    q: 'Do I need an account before booking?',
    a: 'No — guests can book in under a minute. Sign in if you want your passes in one place and to earn 1 free ride after every 10 completed trips.'
  },
  {
    q: 'I reserved a seat but didn’t finish paying. Can I still pay?',
    a: 'Yes. Open Verify / Resume Booking, enter your booking reference and phone number, and tap Complete Payment to reopen Paystack checkout for the same seats.'
  },
  {
    q: 'Do you provide Airport Pickup, Armed Escort and Corporate Car Leasing?',
    a: 'Yes. Request Airport Pickup, Car Rentals with Driver, Armed/Trained Escort, Corporate Leasing or Dispatch under Charter & Escort, or call Novara Rides Line on 09118271561 or 07066500214.'
  },
  {
    q: 'How does the City Ride pickup add-on work for Inter-City trips?',
    a: 'Tick "Add City Ride pickup" and type your street or landmark. We match your postal code, work out the road distance to the park at ₦300/km and add it to your checkout total.'
  }
];

const SectionHeading: React.FC<{ eyebrow: string; title: string }> = ({ eyebrow, title }) => (
  <div>
    <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', color: '#9A4D12', textTransform: 'uppercase' }}>
      {eyebrow}
    </div>
    <h2 className="nv-display" style={{ margin: '0.25rem 0 0', fontSize: 'clamp(1.35rem, 3vw, 1.75rem)', fontWeight: 800, color: '#1A1715', lineHeight: 1.2 }}>
      {title}
    </h2>
  </div>
);

export const HomePage: React.FC<{ user: AuthUser | null; onInstallApp?: () => void }> = ({ user }) => {
  const navigate = useNavigate();
  const [openCategory, setOpenCategory] = useState<ServiceCategory | null>(null);
  const revealRootRef = useRef<HTMLDivElement>(null);
  useScrollReveal(revealRootRef);

  const [intercityType, setIntercityType] = useState<'one_way' | 'return' | 'group'>('one_way');
  const [intercityVehicle, setIntercityVehicle] = useState<'all' | VehicleKey>('all');
  const [toCity, setToCity] = useState<NetworkCity>('Abuja');
  const [intercityCityRide, setIntercityCityRide] = useState(false);
  const [intercityPickupLocation, setIntercityPickupLocation] = useState('');
  const [fromCity, setFromCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [travelDate, setTravelDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [passengers, setPassengers] = useState(1);

  const [shuttleCity, setShuttleCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [shuttleFrom, setShuttleFrom] = useState('Terminus / Ahmadu Bello Way, Jos');
  const [shuttleTo, setShuttleTo] = useState('Bukuru Express / Gyel Junction');
  const [shuttleSeats, setShuttleSeats] = useState(1);

  const [cityService, setCityService] = useState<'on_demand' | 'doorstep_pickup' | 'scheduled'>('on_demand');
  const [airportDirection, setAirportDirection] = useState<'pickup' | 'dropoff'>('pickup');
  const [airportCity, setAirportCity] = useState<'Abuja' | 'Jos'>('Abuja');
  const [hireOption, setHireOption] = useState<VehicleKey>('sienna');
  const [hireService, setHireService] = useState('car_hire');
  const [logisticsOption, setLogisticsOption] = useState<'dispatch_bike' | 'intercity_parcel' | 'cargo_hijet' | 'doorstep_parcel'>('dispatch_bike');

  const [routeTab, setRouteTab] = useState<'all' | 'within' | 'interstate'>('all');
  const [activeFleetId, setActiveFleetId] = useState<VehicleKey>('sienna');
  const [parkCity, setParkCity] = useState<'all' | 'Jos' | 'Abuja' | 'other'>('all');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const activeFleet = VEHICLE_CLASSES.find((f) => f.key === activeFleetId) || VEHICLE_CLASSES[0];
  const activeFleetRows = fleetRows(activeFleet.seats);
  const visibleParks = TERMINALS.filter((t) =>
    parkCity === 'all' ? true : parkCity === 'other' ? t.city !== 'Jos' && t.city !== 'Abuja' : t.city === parkCity
  );
  const filteredRoutes = ROUTE_CARDS.filter((r) => routeTab === 'all' || r.kind === routeTab);

  const fromParkLabel = fromCity === 'Jos' ? 'Jos Park (Old Airport)' : 'Abuja Terminal (Utako)';
  const destinationOptions = INTERSTATE_DESTINATIONS[fromCity];
  const returnUnavailable = intercityType === 'return' && toCity !== 'Jos' && toCity !== 'Abuja';
  const shuttleStops = TERMINALS.filter((t) => t.city === shuttleCity);
  const switchFromCity = (next: 'Jos' | 'Abuja') => {
    setFromCity(next);
    if (!INTERSTATE_DESTINATIONS[next].includes(toCity)) setToCity(INTERSTATE_DESTINATIONS[next][0]);
  };
  const mappedPostal = intercityCityRide ? matchStreetToPostal(intercityPickupLocation, fromCity) : null;
  const pickupSuggestions = intercityCityRide ? suggestAreas(intercityPickupLocation, fromCity) : [];
  const previewPickupKm = mappedPostal
    ? calcRoadKm(mappedPostal.lat, mappedPostal.lng, TERMINAL_COORDS[fromCity].lat, TERMINAL_COORDS[fromCity].lng)
    : 0;
  const previewPickupFee = previewPickupKm > 0 ? Math.round(previewPickupKm * DOORSTEP_RATE_PER_KM) : 0;

  const handleToggle = (id: ServiceCategory) => {
    setOpenCategory((prev) => (prev === id ? null : id));
  };

  const handleContinue = (category: ServiceCategory, e: React.FormEvent) => {
    e.preventDefault();
    if (category === 'intercity') {
      const pax = intercityType === 'group' ? Math.max(2, passengers) : passengers;
      const params = new URLSearchParams({
        from: fromCity,
        to: toCity,
        date: travelDate,
        pax: String(pax),
        mode: intercityType,
        vehicle: intercityVehicle
      });
      if (intercityType === 'return' && returnDate) {
        params.set('returnDate', returnDate);
      }
      if (intercityCityRide) {
        params.set('pickup', '1');
        if (mappedPostal) {
          params.set('pickupPostal', mappedPostal.postalCode);
        }
        if (intercityPickupLocation.trim()) {
          params.set('pickupAddr', intercityPickupLocation.trim());
        }
      }
      navigate(`/intercity?${params.toString()}`);
      return;
    }
    if (category === 'shuttle') {
      const params = new URLSearchParams({ scope: 'within', from: shuttleCity, pax: String(shuttleSeats) });
      if (shuttleFrom) params.set('originTerminal', shuttleFrom);
      if (shuttleTo) params.set('destTerminal', shuttleTo);
      navigate(`/intercity?${params.toString()}`);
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
      navigate(`/charter?vehicle=${hireOption}&service=${hireService}`);
      return;
    }
    navigate(`/delivery?service=${logisticsOption}`);
  };

  const renderServiceMenu = (category: ServiceCategory) => (
    <form
      onSubmit={(e) => handleContinue(category, e)}
      className="nv-reveal-in"
      style={{
        gridColumn: '1 / -1',
        background: '#FFFFFF',
        borderRadius: 20,
        border: '1.5px solid #C86D1F',
        padding: '1.35rem 1.4rem',
        boxShadow: '0 14px 34px rgba(20, 18, 16, 0.08)',
        display: 'grid',
        gap: '1rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: '#1A1715' }}>
            {SERVICE_TILES.find((t) => t.id === category)?.label}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#6C635B' }}>
            {SERVICE_TILES.find((t) => t.id === category)?.desc}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpenCategory(null)}
          style={{ background: '#F3EFE6', border: 'none', color: '#44403C', fontWeight: 600, cursor: 'pointer', fontSize: '0.78rem', padding: '0.35rem 0.75rem', borderRadius: 999 }}
        >
          Close
        </button>
      </div>

      {category === 'intercity' && (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
            <div>
              <label className="nv-label">Trip type</label>
              <select className="nv-select" value={intercityType} onChange={(e) => setIntercityType(e.target.value as typeof intercityType)}>
                <option value="one_way">One-way seat</option>
                <option value="return">Return trip</option>
                <option value="group">Group booking (5+ seats · 5% off)</option>
              </select>
            </div>
            <div>
              <label className="nv-label">Vehicle type</label>
              <select className="nv-select" value={intercityVehicle} onChange={(e) => setIntercityVehicle(e.target.value as typeof intercityVehicle)}>
                <option value="all">Any vehicle</option>
                {VEHICLE_CLASSES.filter((v) => v.key !== 'shuttle' && !CHARTER_ONLY.includes(v.key)).map((v) => (
                  <option key={v.key} value={v.key}>{v.name} ({v.seats} seats)</option>
                ))}
              </select>
            </div>
            <div>
              <label className="nv-label">From</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <select className="nv-select" value={fromCity} onChange={(e) => switchFromCity(e.target.value as 'Jos' | 'Abuja')} style={{ fontWeight: 600 }}>
                  <option value="Jos">Jos (Old Airport Park)</option>
                  <option value="Abuja">Abuja (Utako)</option>
                </select>
                <button
                  type="button"
                  title="Swap cities"
                  disabled={toCity !== 'Jos' && toCity !== 'Abuja'}
                  onClick={() => {
                    const nextFrom = fromCity === 'Jos' ? 'Abuja' : 'Jos';
                    setFromCity(nextFrom);
                    setToCity(fromCity);
                  }}
                  style={{ flexShrink: 0, width: 44, height: 46, borderRadius: 12, border: '1px solid rgba(28,25,23,0.14)', background: '#FCF9F4', color: '#78350F', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <ArrowLeftRight size={15} />
                </button>
              </div>
            </div>
            <div>
              <label className="nv-label">To</label>
              <select className="nv-select" value={toCity} onChange={(e) => setToCity(e.target.value as NetworkCity)} style={{ fontWeight: 600 }}>
                {destinationOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="nv-label">Departure date</label>
              <input className="nv-input" type="date" value={travelDate} onChange={(e) => setTravelDate(e.target.value)} />
            </div>
            {intercityType === 'return' && (
              <div>
                <label className="nv-label">Return date</label>
                <input className="nv-input" type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
              </div>
            )}
            <div>
              <label className="nv-label">Seats</label>
              <select className="nv-select" value={passengers} onChange={(e) => setPassengers(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'}</option>
                ))}
              </select>
            </div>
          </div>

          <div
            style={{
              background: '#FCF9F4',
              border: '1px solid rgba(28, 25, 23, 0.1)',
              borderRadius: 14,
              padding: '0.75rem 0.9rem',
              display: 'grid',
              gap: '0.6rem'
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: '#1A1715' }}>
              <input
                type="checkbox"
                checked={intercityCityRide}
                onChange={(e) => setIntercityCityRide(e.target.checked)}
              />
              Add City Ride pickup from your location to {fromParkLabel} (₦300/km · added to checkout)
            </label>
            {intercityCityRide && (
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                <input
                  className="nv-input"
                  style={{ background: '#FFFFFF' }}
                  placeholder={
                    fromCity === 'Jos'
                      ? 'Type your street, area or landmark (e.g. Rayfield, Zaramaganda, Rantya, Bukuru)'
                      : 'Type your street, area or landmark (e.g. Wuse 2, Gwarinpa, Maitama, Lugbe)'
                  }
                  value={intercityPickupLocation}
                  onChange={(e) => setIntercityPickupLocation(e.target.value)}
                />
                {pickupSuggestions.length > 0 && !mappedPostal && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {pickupSuggestions.map((s) => (
                      <button
                        key={s.postalCode}
                        type="button"
                        onClick={() => setIntercityPickupLocation(s.label)}
                        style={{
                          fontSize: '0.75rem',
                          padding: '0.3rem 0.65rem',
                          borderRadius: 999,
                          border: '1px solid rgba(28,25,23,0.14)',
                          background: '#FFFFFF',
                          color: '#292524',
                          cursor: 'pointer'
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
                {mappedPostal ? (
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#92400E' }}>
                    Matched: {mappedPostal.label} (Postal {mappedPostal.postalCode}) · {previewPickupKm} km to {fromParkLabel} → <strong>+₦{previewPickupFee.toLocaleString()}</strong> (added to checkout)
                  </div>
                ) : (
                  intercityPickupLocation.trim().length >= 3 && (
                    <div style={{ fontSize: '0.76rem', color: '#6C635B' }}>
                      Tip: Mention your neighborhood or nearest junction (e.g. {fromCity === 'Jos' ? 'Rayfield, Dadin Kowa, Tudun Wada, Lamingo, Bukuru' : 'Wuse II, Maitama, Garki, Gwarinpa, Lokogoma'}) so we can auto-match your postal code.
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {returnUnavailable && (
            <div style={{ fontSize: '0.78rem', color: '#9A4D12', fontWeight: 600 }}>
              Return trips are bookable on Jos ⇄ Abuja. For {toCity}, book your outbound seat now and the return leg separately.
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="nv-btn nv-btn-primary">
              Continue <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {category === 'shuttle' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">City</label>
            <select
              className="nv-select"
              value={shuttleCity}
              onChange={(e) => {
                setShuttleCity(e.target.value as 'Jos' | 'Abuja');
                setShuttleFrom('Terminus / Ahmadu Bello Way, Jos');
                setShuttleTo('Bukuru Express / Gyel Junction');
              }}
            >
              <option value="Jos">Jos (Plateau State)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Pick-up stop</label>
            <select className="nv-select" value={shuttleFrom} onChange={(e) => setShuttleFrom(e.target.value)}>
              {shuttleStops.map((t) => (
                <option key={t.name} value={t.name}>{t.short}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="nv-label">Drop-off stop</label>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <select className="nv-select" value={shuttleTo} onChange={(e) => setShuttleTo(e.target.value)}>
                {shuttleStops.map((t) => (
                  <option key={t.name} value={t.name}>{t.short}</option>
                ))}
              </select>
              <button
                type="button"
                title="Swap stops"
                onClick={() => {
                  setShuttleFrom(shuttleTo);
                  setShuttleTo(shuttleFrom);
                }}
                style={{ flexShrink: 0, width: 44, height: 46, borderRadius: 12, border: '1px solid rgba(28,25,23,0.14)', background: '#FCF9F4', color: '#78350F', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <ArrowLeftRight size={15} />
              </button>
            </div>
          </div>
          <div>
            <label className="nv-label">Seats</label>
            <select className="nv-select" value={shuttleSeats} onChange={(e) => setShuttleSeats(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Pick Time &amp; Seat <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'city_ride' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Ride service</label>
            <select className="nv-select" value={cityService} onChange={(e) => setCityService(e.target.value as typeof cityService)}>
              <option value="on_demand">Book a City Ride Now (Jos & Abuja)</option>
              <option value="scheduled">Schedule a City Ride</option>
              <option value="doorstep_pickup">City Ride Pickup to Inter-City Terminal (₦300/km)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'airport' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Direction</label>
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
          <button type="submit" className="nv-btn nv-btn-primary">
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'car_hire' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Service</label>
            <select className="nv-select" value={hireService} onChange={(e) => setHireService(e.target.value)}>
              {CHARTER_SERVICES.map((sv) => (
                <option key={sv.id} value={sv.id}>{sv.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="nv-label">Vehicle class</label>
            <select className="nv-select" value={hireOption} onChange={(e) => setHireOption(e.target.value as VehicleKey)}>
              {VEHICLE_CLASSES.map((v) => (
                <option key={v.key} value={v.key}>
                  {v.name} ({v.seats} seats · from ₦{v.charterRateNgn.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Request Quote <ChevronRight size={16} />
          </button>
        </div>
      )}

      {category === 'logistics' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Delivery or dispatch type</label>
            <select className="nv-select" value={logisticsOption} onChange={(e) => setLogisticsOption(e.target.value as typeof logisticsOption)}>
              <option value="dispatch_bike">Express Dispatch Bike (Same-Day)</option>
              <option value="intercity_parcel">Inter-City Parcel (Jos ⇄ Abuja)</option>
              <option value="cargo_hijet">Cargo · Hi-Jet & Truck</option>
              <option value="doorstep_parcel">Doorstep Parcel Pickup & Drop-off</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Continue <ChevronRight size={16} />
          </button>
        </div>
      )}
    </form>
  );

  return (
    <div ref={revealRootRef} style={{ display: 'grid', gap: '2rem', maxWidth: 900, margin: '0 auto' }}>
      {/* Hero: headline + fleet lineup card */}
      <section className="nv-hero">
        <div className="nv-hero-copy">
          <div className="nv-hero-tags">
            <span className="nv-hero-tag is-dark">Novara Global Group</span>
            <span className="nv-hero-tag is-amber">Abuja &amp; Jos</span>
          </div>
          <h1 className="nv-display nv-hero-title">
            Travel between Jos, Bukuru &amp; Abuja — <em>simply.</em>
          </h1>
          <p className="nv-hero-lead">
            The Jos ⇄ Bukuru shuttle, airport pickups and Jos ⇄ Abuja interstate seats. Book as a guest in under a minute, or sign in to earn a free ride after 10 trips.
          </p>
          <div className="nv-hero-actions">
            <a href="#book" className="nv-hero-cta">
              Book Your Ride Now <ChevronRight size={17} />
            </a>
            <a href="tel:+2349118271561" className="nv-hero-phone">
              <span className="nv-hero-phone-icon">
                <Phone size={15} />
              </span>
              09118271561
            </a>
          </div>
        </div>

        <div className="nv-fleet-card" aria-label="Active fleet lineup">
          <span className="nv-fleet-chip">
            <span className="nv-infobar-dot" aria-hidden="true" /> Jos Old Airport Park · Abuja Utako
          </span>
          <div className="nv-fleet-art" aria-hidden="true">
            <span className="nv-fleet-road" />
            <span className="nv-fleet-icon is-lg">
              <BusFront size={34} />
            </span>
            <span className="nv-fleet-icon">
              <CarFront size={28} />
            </span>
            <span className="nv-fleet-icon">
              <Bus size={28} />
            </span>
          </div>
          <div className="nv-fleet-copy">
            <span className="nv-fleet-eyebrow">Active fleet lineup</span>
            <strong className="nv-fleet-title">Toyota Sienna · Peugeot 406 · <span style={{ whiteSpace: 'nowrap' }}>12-Seater Bus</span></strong>
            <span className="nv-fleet-fares nv-mono">Jos–Bukuru ₦200 · Jos ⇄ Abuja from ₦16,000</span>
          </div>
        </div>
      </section>

      {/* Spacious 3x2 (2x3 mobile) Editorial Service Grid */}
      <section id="book" className="nv-service-grid" style={{ scrollMarginTop: 90 }}>
        {SERVICE_TILES.map((tile) => {
          const isOpen = openCategory === tile.id;
          return (
            <React.Fragment key={tile.id}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => handleToggle(tile.id)}
                className={`nv-service-card ${isOpen ? 'is-open' : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      background: tile.tint,
                      color: tile.accent,
                      display: 'grid',
                      placeItems: 'center'
                    }}
                  >
                    {tile.icon}
                  </div>
                  {tile.price && (
                    <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#9A4D12' }}>
                      {tile.price}
                    </span>
                  )}
                </div>
                <div style={{ display: 'grid', gap: 3 }}>
                  <div style={{ fontWeight: 700, fontSize: '1.02rem', color: '#1A1715' }}>{tile.label}</div>
                  <div style={{ fontSize: '0.82rem', color: '#6C635B', lineHeight: 1.4 }}>{tile.desc}</div>
                </div>
              </button>
              {isOpen && renderServiceMenu(tile.id)}
            </React.Fragment>
          );
        })}
      </section>

      {/* Scrolling services ticker */}
      <div className="nv-ticker" aria-label="Novara services">
        <div className="nv-ticker-track">
          {[0, 1].map((copy) => (
            <div key={copy} className="nv-ticker-group" aria-hidden={copy === 1}>
              {TICKER_ITEMS.map((item, idx) => (
                <span key={item} className="nv-ticker-item">
                  <span className={`nv-ticker-dot nv-ticker-dot-${idx % 3}`} />
                  {item}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Understated Human Utility Row */}
      <section
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          padding: '1.1rem 1.35rem',
          borderRadius: 18,
          background: '#EFE8DC',
          fontSize: '0.88rem'
        }}
      >
        <div style={{ color: '#3F3A35' }}>
          <strong style={{ color: '#1A1715' }}>Already have a booking?</strong> Look up your QR ticket, change seats, or check a refund.
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
          <Link to="/manage" className="nv-btn nv-btn-outline" style={{ minHeight: 40, padding: '0.45rem 1rem', fontSize: '0.83rem' }}>
            Manage booking
          </Link>
          {(!user || user.isGuest) && (
            <Link to="/login" className="nv-btn nv-btn-navy" style={{ minHeight: 40, padding: '0.45rem 1rem', fontSize: '0.83rem' }}>
              10 Rides = 1 Free
            </Link>
          )}
        </div>
      </section>

      {/* Route Network & Fixed Naira Fares */}
      <section id="routes" data-reveal style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.85rem' }}>
          <SectionHeading eyebrow="Route network" title="City shuttles & interstate corridors" />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All (${ROUTE_CARDS.length})` },
              { id: 'interstate', label: `Interstate (${ROUTE_CARDS.filter((r) => r.kind === 'interstate').length})` },
              { id: 'within', label: `Within-State (${ROUTE_CARDS.filter((r) => r.kind === 'within').length})` }
            ].map((tab) => {
              const active = routeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRouteTab(tab.id as typeof routeTab)}
                  style={{
                    padding: '0.42rem 0.9rem',
                    borderRadius: 999,
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #1C1917' : '1px solid rgba(28,25,23,0.14)',
                    background: active ? '#1C1917' : '#FFFFFF',
                    color: active ? '#FAF7F2' : '#44403C'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div key={routeTab} style={{ display: 'grid', gap: '0.7rem' }}>
          {filteredRoutes.map((r, idx) => (
            <div
              key={r.id}
              className="nv-card nv-reveal-in nv-route-card"
              style={{ ...stagger(idx), padding: '1rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}
            >
              <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={r.kind === 'interstate' ? 'nv-badge nv-badge-amber' : 'nv-badge'}>
                    {r.kind === 'interstate' ? 'Interstate' : 'Within-State'}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#6C635B' }}>{r.tier}</span>
                </div>
                <div style={{ fontSize: '1.02rem', fontWeight: 700, color: '#1A1715' }}>
                  {r.from} <span className="nv-route-arrow">→</span> {r.to}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#6C635B' }}>
                  {r.duration} · {r.hours}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#6C635B' }}>Fleet: {r.fleet}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#6C635B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{r.fareUnit}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1A1715', fontVariantNumeric: 'tabular-nums' }}>{r.fare}</div>
                </div>
                <Link to={r.toUrl} className="nv-btn nv-btn-navy nv-route-btn" style={{ minHeight: 40, padding: '0.45rem 1rem', fontSize: '0.83rem' }}>
                  {r.id === 'r-city-ride' ? 'Book Ride' : 'Book Seat'} <ChevronRight size={15} className="nv-route-btn-icon" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Services Across Abuja & Jos */}
      <section id="services" style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <SectionHeading eyebrow="Our services" title="Every journey across Abuja & Jos" />
        <div className="nv-grid-3">
          {SERVICE_CARDS.map((card, idx) => (
            <Link key={card.title} to={card.to} data-reveal className="nv-card" style={{ ...stagger(idx), display: 'grid', gap: '0.45rem', alignContent: 'start' }}>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', color: '#9A4D12', textTransform: 'uppercase' }}>{card.eyebrow}</span>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#1A1715' }}>{card.title}</h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#6C635B', lineHeight: 1.5 }}>{card.desc}</p>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#C86D1F', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                {card.cta} <ChevronRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Fleet Showroom with Cabin Layout Preview */}
      <section id="fleet" data-reveal style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <SectionHeading eyebrow="Our fleet" title="See each vehicle & its exact cabin layout" />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="tablist" aria-label="Fleet vehicles">
          {VEHICLE_CLASSES.map((f) => {
            const active = f.key === activeFleet.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFleetId(f.key)}
                style={{
                  padding: '0.45rem 0.95rem',
                  borderRadius: 999,
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: active ? '1px solid #C86D1F' : '1px solid rgba(28,25,23,0.14)',
                  background: active ? '#FDF1E6' : '#FFFFFF',
                  color: active ? '#9A4D12' : '#44403C'
                }}
              >
                {f.name}
              </button>
            );
          })}
        </div>

        <div key={activeFleet.key} className="nv-card nv-grid-2 nv-reveal-in" style={{ alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="nv-badge">{activeFleet.tier}</span>
              <span className="nv-badge nv-badge-amber">{activeFleet.seats} passenger seats + driver</span>
            </div>
            <h3 className="nv-display" style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#1A1715' }}>
              {activeFleet.name}
            </h3>
            <p style={{ margin: 0, color: '#6C635B', fontSize: '0.9rem', lineHeight: 1.6 }}>{activeFleet.desc}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {activeFleet.amenities.map((a) => (
                <span key={a} className="nv-badge" style={{ background: '#FCF9F4', border: '1px solid rgba(28,25,23,0.08)' }}>
                  <Check size={12} color="#C86D1F" /> {a}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#6C635B' }}>Private charter from:</span>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1A1715' }}>₦{activeFleet.charterRateNgn.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              {CHARTER_ONLY.includes(activeFleet.key) ? (
                <Link to={FLEET_BOOK_URL[activeFleet.key]} className="nv-btn nv-btn-primary">
                  Request {activeFleet.short} Charter <ChevronRight size={15} />
                </Link>
              ) : (
                <>
                  <Link to={FLEET_BOOK_URL[activeFleet.key]} className="nv-btn nv-btn-primary">
                    Book a Seat <ChevronRight size={15} />
                  </Link>
                  <Link to={`/charter?vehicle=${activeFleet.key}`} className="nv-btn nv-btn-outline">
                    Charter Full Vehicle
                  </Link>
                </>
              )}
            </div>
          </div>

          <div
            aria-label={`${activeFleet.name} cabin layout`}
            style={{ background: '#F7F3EC', borderRadius: 18, padding: '1rem', display: 'grid', gap: '0.45rem', border: '1px solid rgba(28,25,23,0.08)' }}
          >
            <div style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', color: '#6C635B', paddingBottom: '0.35rem', borderBottom: '1px dashed rgba(28,25,23,0.18)' }}>
              ▲ FRONT · {activeFleet.seats} + DRIVER
            </div>
            {activeFleetRows.map((row, rIdx) => (
              <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: `repeat(${row.length}, 1fr)`, gap: '0.4rem' }}>
                {row.map((cell, cIdx) => {
                  const compact = activeFleet.seats > 12;
                  const base: React.CSSProperties = { borderRadius: 10, minHeight: compact ? 36 : 50, display: 'grid', placeItems: 'center', alignContent: 'center', fontSize: compact ? '0.72rem' : '0.8rem', fontWeight: 700 };
                  if (cell === 'DRV') {
                    return (
                      <div key={`drv-${cIdx}`} style={{ ...base, background: '#1C1917', color: '#FAF7F2' }}>
                        DRV
                        {!compact && <span style={{ fontSize: '0.6rem', fontWeight: 600, color: '#FCD34D' }}>Driver</span>}
                      </div>
                    );
                  }
                  if (cell === 'GAP') {
                    return (
                      <div key={`gap-${rIdx}-${cIdx}`} style={{ ...base, fontSize: '0.58rem', fontWeight: 600, color: '#6B6258', letterSpacing: '0.08em' }}>
                        {rIdx === 0 ? '' : 'AISLE'}
                      </div>
                    );
                  }
                  return (
                    <div key={`seat-${cell}`} style={{ ...base, background: '#FFFFFF', color: '#1A1715', border: '1px solid rgba(28,25,23,0.12)' }}>
                      #{cell}
                      {!compact && <span style={{ fontSize: '0.6rem', fontWeight: 600, color: '#9A4D12' }}>Open</span>}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Parks & Boarding Hubs */}
      <section id="terminals" data-reveal style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.85rem' }}>
          <SectionHeading eyebrow="Pickup & drop-off network" title="Novara parks & shuttle stops" />
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All (${TERMINALS.length})` },
              { id: 'Jos', label: 'Jos' },
              { id: 'Abuja', label: 'Abuja' }
            ].map((tab) => {
              const active = parkCity === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setParkCity(tab.id as typeof parkCity)}
                  style={{
                    padding: '0.42rem 0.9rem',
                    borderRadius: 999,
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #1C1917' : '1px solid rgba(28,25,23,0.14)',
                    background: active ? '#1C1917' : '#FFFFFF',
                    color: active ? '#FAF7F2' : '#44403C'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
        <div key={parkCity} className="nv-grid-3">
          {visibleParks.map((hub, idx) => (
            <div key={hub.name} className="nv-card nv-reveal-in" style={{ ...stagger(idx), display: 'grid', gap: '0.45rem', alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="nv-badge">{hub.city} · {hub.state}</span>
                <span style={{ fontSize: '0.74rem', color: '#6C635B', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} color="#C86D1F" /> {hub.hours}
                </span>
              </div>
              <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem', fontWeight: 700, color: '#1A1715' }}>{hub.short}</h3>
              <div style={{ fontSize: '0.84rem', color: '#3F3A35', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <MapPin size={15} color="#C86D1F" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{hub.address}</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#6C635B', lineHeight: 1.45 }}>Landmark: {hub.landmark}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Rider Stories & FAQ */}
      <section className="nv-grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <SectionHeading eyebrow="Rider stories" title="Trusted across Plateau & FCT" />
          {RIDER_STORIES.map((story, idx) => (
            <div key={story.author} data-reveal className="nv-card" style={{ ...stagger(idx), padding: '1rem 1.15rem', display: 'grid', gap: '0.45rem' }}>
              <div style={{ display: 'flex', gap: 2 }} aria-label="5 out of 5 stars">
                {[0, 1, 2, 3, 4].map((s) => (
                  <Star key={s} size={13} fill="#C86D1F" color="#C86D1F" />
                ))}
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem', color: '#1A1715', lineHeight: 1.55 }}>&ldquo;{story.quote}&rdquo;</p>
              <div style={{ fontSize: '0.76rem', color: '#6C635B', fontWeight: 600 }}>
                {story.author} · <span style={{ color: '#9A4D12' }}>{story.meta}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <SectionHeading eyebrow="Frequently asked" title="Quick answers before you board" />
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} data-reveal className="nv-card" style={{ ...stagger(idx), padding: '0.9rem 1.1rem' }}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontSize: '0.9rem', fontWeight: 700, color: '#1A1715' }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown size={17} color="#9A4D12" style={{ flexShrink: 0, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s ease' }} />
                  </button>
                  {isOpen && (
                    <p className="nv-reveal-in" style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: '#6C635B', lineHeight: 1.55 }}>{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Call / WhatsApp Booking Banner */}
      <section
        style={{
          background: '#1C1917',
          color: '#FAF7F2',
          borderRadius: 22,
          padding: 'clamp(1.35rem, 3vw, 1.9rem)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.1rem'
        }}
      >
        <div style={{ display: 'grid', gap: '0.35rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', color: '#FCD34D', textTransform: 'uppercase' }}>
            Online &amp; offline booking · Abuja &amp; Jos
          </div>
          <h2 className="nv-display" style={{ margin: 0, fontSize: 'clamp(1.25rem, 3vw, 1.6rem)', fontWeight: 800, lineHeight: 1.25 }}>
            Prefer to call? <a href="tel:+2349118271561" style={{ color: '#FCD34D' }}>09118271561</a>
            {' · '}
            <a href="tel:+2347066500214" style={{ color: '#FCD34D' }}>07066500214</a>
          </h2>
          {(!user || user.isGuest) && (
            <div style={{ fontSize: '0.84rem', color: 'rgba(250,247,242,0.72)' }}>
              Sign in anytime to track your bookings and earn 1 free ride after 10 completed trips.
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
          <a href="tel:+2349118271561" className="nv-btn nv-btn-primary">
            <Phone size={15} /> Call to Book
          </a>
          <a
            href="https://wa.me/2349118271561?text=Hello%20Novara%20Ride%2C%20I%20want%20to%20book%20a%20ride."
            target="_blank"
            rel="noreferrer"
            className="nv-btn"
            style={{ background: 'rgba(250,247,242,0.1)', color: '#FAF7F2', border: '1px solid rgba(250,247,242,0.24)' }}
          >
            WhatsApp Us
          </a>
        </div>
      </section>
    </div>
  );
};
