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
  ChevronDown,
  Phone,
  MapPin,
  Clock,
  Check,
  Star,
  ShieldCheck
} from 'lucide-react';
import { AuthUser } from '../api';
import { TERMINAL_COORDS, DOORSTEP_RATE_PER_KM, calcRoadKm, matchStreetToPostal, suggestAreas } from '../postalCodes';

type ServiceCategory = 'intercity' | 'shuttle' | 'city_ride' | 'airport' | 'car_hire' | 'logistics';

const SERVICE_TILES: Array<{
  id: ServiceCategory;
  label: string;
  desc: string;
  badge: string;
  tint: string;
  accent: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'intercity',
    label: 'Inter-City',
    desc: 'Jos (Old Airport) ⇄ Abuja daily departures',
    badge: '',
    tint: '#E6F9FA',
    accent: '#005F6B',
    icon: <BusFront size={23} strokeWidth={1.9} />
  },
  {
    id: 'shuttle',
    label: 'Metro Shuttle',
    desc: 'Jos–Bukuru 7-seater shuttle',
    badge: '₦200 / drop',
    tint: '#FEF3C7',
    accent: '#92400E',
    icon: <Bus size={23} strokeWidth={1.9} />
  },
  {
    id: 'city_ride',
    label: 'City Ride',
    desc: 'On-demand local rides (Jos & Abuja)',
    badge: 'Instant pickup',
    tint: '#E6F9FA',
    accent: '#007B84',
    icon: <CarFront size={23} strokeWidth={1.9} />
  },
  {
    id: 'airport',
    label: 'Airport',
    desc: 'Abuja (ABV) & Jos (JOS) transfers',
    badge: 'Pickup & drop-off',
    tint: '#FFF1F2',
    accent: '#B5121F',
    icon: <Plane size={23} strokeWidth={1.9} />
  },
  {
    id: 'car_hire',
    label: 'Car Hire',
    desc: 'Private chauffeur & full vehicle charter',
    badge: 'Full vehicle',
    tint: '#FEF3C7',
    accent: '#713F12',
    icon: <KeyRound size={22} strokeWidth={1.9} />
  },
  {
    id: 'logistics',
    label: 'Logistics',
    desc: 'Parcels, dispatch bikes & cargo',
    badge: 'Same-day',
    tint: '#E6F9FA',
    accent: '#022C33',
    icon: <Truck size={23} strokeWidth={1.9} />
  }
];

interface FleetItem {
  id: 'sienna' | 'bus12' | 'peugeot406' | 'shuttle';
  name: string;
  tier: string;
  seats: number;
  fareLabel: string;
  desc: string;
  amenities: string[];
  bookTo: string;
  charterTo: string;
  rows: Array<Array<'DRV' | 'GAP' | number>>;
}

const FLEET_SHOWROOM: FleetItem[] = [
  {
    id: 'sienna',
    name: 'Toyota Sienna (5 + Driver)',
    tier: 'INTER-CITY EXPRESS',
    seats: 5,
    fareLabel: '₦22,000 / seat',
    desc: 'Spacious 5-passenger executive minivan with cold A/C, individual window seats, and generous luggage bay for Jos ⇄ Abuja.',
    amenities: ['Air Conditioning', 'GPS Tracking', 'USB Charging', 'Extra Legroom', 'Luggage Bay'],
    bookTo: '/intercity?from=Jos&vehicle=sienna',
    charterTo: '/charter?vehicle=sienna',
    rows: [
      ['DRV', 'GAP', 1],
      [2, 'GAP', 3],
      [4, 'GAP', 5]
    ]
  },
  {
    id: 'bus12',
    name: '12-Seater Bus (12 + Driver)',
    tier: 'INTER-CITY COACH',
    seats: 12,
    fareLabel: '₦16,000 / seat',
    desc: 'Dependable high-roof 12-seater coach built for comfortable group & daily commuter departures between Jos Old Airport Park and Utako.',
    amenities: ['Air Conditioning', 'GPS Tracking', 'Luggage Compartment', 'Group Discount (5+)'],
    bookTo: '/intercity?from=Jos&vehicle=bus12',
    charterTo: '/charter?vehicle=bus12',
    rows: [
      ['DRV', 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [9, 10, 11, 12]
    ]
  },
  {
    id: 'peugeot406',
    name: 'Peugeot 406 (3 + Driver)',
    tier: 'EXECUTIVE SEDAN',
    seats: 3,
    fareLabel: '₦25,000 / seat',
    desc: 'Fast, quiet 3-passenger executive saloon with extra rear legroom — ideal for business travelers and direct Jos ⇄ Abuja runs.',
    amenities: ['Air Conditioning', 'Quiet Cabin', 'GPS Tracking', 'USB Charging', 'Fast Boarding'],
    bookTo: '/intercity?from=Jos&vehicle=peugeot406',
    charterTo: '/charter?vehicle=peugeot406',
    rows: [
      ['DRV', 'GAP', 1],
      [2, 'GAP', 3]
    ]
  },
  {
    id: 'shuttle',
    name: '7-Seater Metro Shuttle (7 + Driver)',
    tier: 'JOS–BUKURU METRO',
    seats: 7,
    fareLabel: '₦200 / drop',
    desc: 'Frequent fixed-fare Jos–Bukuru city shuttle running from 6:00 AM to 1:00 AM with instant seat reservation and QR boarding.',
    amenities: ['Fixed ₦200 Fare', '6AM – 1AM Daily', 'GPS Tracking', 'Instant QR Pass'],
    bookTo: '/intercity?trip=trip-jos-bukuru-shuttle-1',
    charterTo: '/charter?vehicle=shuttle',
    rows: [
      ['DRV', 'GAP', 1],
      [2, 3, 4],
      [5, 6, 7]
    ]
  }
];

const ROUTE_CARDS = [
  {
    id: 'r-jos-abj-sienna',
    kind: 'interstate' as const,
    tier: 'Morning & Midday Express',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '6:30 AM · 11:30 AM • Toyota Sienna (5 + driver) • ~3h 45m',
    fare: '₦22,000',
    toUrl: '/intercity?from=Jos&vehicle=sienna'
  },
  {
    id: 'r-jos-abj-bus',
    kind: 'interstate' as const,
    tier: 'Daily Coach',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '8:00 AM · 1:30 PM • 12-Seater Bus (12 + driver) • ~4h 00m',
    fare: '₦16,000',
    toUrl: '/intercity?from=Jos&vehicle=bus12'
  },
  {
    id: 'r-jos-abj-406',
    kind: 'interstate' as const,
    tier: 'Executive Saloon',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '9:30 AM · 3:30 PM • Peugeot 406 (3 + driver) • ~3h 35m',
    fare: '₦25,000',
    toUrl: '/intercity?from=Jos&vehicle=peugeot406'
  },
  {
    id: 'r-abj-jos',
    kind: 'interstate' as const,
    tier: 'Abuja Return Departures',
    from: 'Abuja (Utako Terminal)',
    to: 'Jos (Old Airport Park)',
    meta: '7:00 AM – 4:00 PM • Sienna, 12-Seater Bus & Peugeot 406',
    fare: '₦16,000 – ₦25,000',
    toUrl: '/intercity?from=Abuja'
  },
  {
    id: 'r-jos-shuttle',
    kind: 'within' as const,
    tier: 'Metro Shuttle',
    from: 'Terminus (Jos)',
    to: 'Bukuru Express / Gyel',
    meta: '6:30 AM – 7:30 PM • 7-Seater Metro Shuttle • Fixed drop fare',
    fare: '₦200',
    toUrl: '/intercity?trip=trip-jos-bukuru-shuttle-1'
  },
  {
    id: 'r-city-ride',
    kind: 'within' as const,
    tier: 'On-Demand City Ride',
    from: 'Your Street / Estate',
    to: 'Old Airport Park or Citywide',
    meta: 'Jos & Abuja • Street-matched pickup • ₦300/km add-on to checkout',
    fare: '₦300 / km',
    toUrl: '/ride'
  }
];

const FAQ_ITEMS = [
  {
    q: 'Where is the Nov-Ara Jos Park located?',
    a: 'Our Jos departure park is at Novara Jos Park, Old Airport Junction, Jos South (Postal 930253). In Abuja, we operate from Novara Abuja Terminal, Obafemi Awolowo Way, Utako.'
  },
  {
    q: 'How does the City Ride pickup add-on work when booking Inter-City?',
    a: 'Simply tick "Add City Ride pickup" and type your street, area, or landmark (like Rayfield, Zaramaganda, Rantya, Bukuru, Wuse 2, or Gwarinpa). We automatically match your postal code, calculate the road distance to the park at ₦300/km, and add it directly to your Paystack checkout total.'
  },
  {
    q: 'Can I pick my exact seat and book for a group?',
    a: 'Yes. On Step 1 of booking, pick your departure time and tap your exact seat(s) on the live cabin map. Booking 5 or more seats automatically applies a 5% group discount.'
  },
  {
    q: 'Do I need to create an account to book a trip?',
    a: 'No — guest checkout works in under a minute and issues an instant QR boarding ticket. If you sign in, every 10 completed rides earn you 1 free ride through Novara Miles.'
  },
  {
    q: 'How do I reach dispatch if I need help?',
    a: 'Call or WhatsApp Novara Rides Line on 09118271561 or 07066500214, or email novaraglobalgrouphq@gmail.com.'
  }
];

export const HomePage: React.FC<{ user: AuthUser | null; onInstallApp?: () => void }> = ({ user }) => {
  const navigate = useNavigate();
  const [openCategory, setOpenCategory] = useState<ServiceCategory | null>('intercity');

  const [intercityType, setIntercityType] = useState<'one_way' | 'return' | 'group'>('one_way');
  const [intercityVehicle, setIntercityVehicle] = useState<'all' | 'sienna' | 'bus12' | 'peugeot406'>('all');
  const [intercityCityRide, setIntercityCityRide] = useState(false);
  const [intercityPickupLocation, setIntercityPickupLocation] = useState('');
  const [fromCity, setFromCity] = useState<'Jos' | 'Abuja'>('Jos');
  const [travelDate, setTravelDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [passengers, setPassengers] = useState(1);

  const [shuttleDirection, setShuttleDirection] = useState<'jos_bukuru' | 'bukuru_jos'>('jos_bukuru');
  const [shuttleSeats, setShuttleSeats] = useState(1);

  const [cityService, setCityService] = useState<'on_demand' | 'doorstep_pickup' | 'scheduled'>('on_demand');
  const [airportDirection, setAirportDirection] = useState<'pickup' | 'dropoff'>('pickup');
  const [airportCity, setAirportCity] = useState<'Abuja' | 'Jos'>('Abuja');
  const [hireOption, setHireOption] = useState<'sienna' | 'shuttle' | 'bus12' | 'peugeot406'>('sienna');
  const [logisticsOption, setLogisticsOption] = useState<'dispatch_bike' | 'intercity_parcel' | 'cargo_hijet' | 'doorstep_parcel'>('dispatch_bike');

  const [routeTab, setRouteTab] = useState<'all' | 'within' | 'interstate'>('all');
  const [activeFleetId, setActiveFleetId] = useState<FleetItem['id']>('sienna');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const toCity = fromCity === 'Jos' ? 'Abuja' : 'Jos';
  const fromParkLabel = fromCity === 'Jos' ? 'Jos Park (Old Airport)' : 'Abuja Terminal (Utako)';
  const toParkLabel = toCity === 'Jos' ? 'Jos Park (Old Airport)' : 'Abuja Terminal (Utako)';
  const mappedPostal = intercityCityRide ? matchStreetToPostal(intercityPickupLocation, fromCity) : null;
  const pickupSuggestions = intercityCityRide ? suggestAreas(intercityPickupLocation, fromCity) : [];
  const previewPickupKm = mappedPostal
    ? calcRoadKm(mappedPostal.lat, mappedPostal.lng, TERMINAL_COORDS[fromCity].lat, TERMINAL_COORDS[fromCity].lng)
    : 0;
  const previewPickupFee = previewPickupKm > 0 ? Math.round(previewPickupKm * DOORSTEP_RATE_PER_KM) : 0;

  const activeFleet = FLEET_SHOWROOM.find((f) => f.id === activeFleetId) || FLEET_SHOWROOM[0];
  const filteredRoutes = ROUTE_CARDS.filter((r) => routeTab === 'all' || r.kind === routeTab);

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
        borderRadius: 18,
        border: '1.5px solid #00B5BF',
        padding: '1.25rem 1.35rem',
        boxShadow: '0 14px 32px rgba(2, 44, 51, 0.08)',
        display: 'grid',
        gap: '1rem'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <div className="nv-display" style={{ fontWeight: 800, fontSize: '1.02rem', color: '#022C33' }}>
            {SERVICE_TILES.find((t) => t.id === category)?.label}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#4A6368' }}>
            {SERVICE_TILES.find((t) => t.id === category)?.desc}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpenCategory(null)}
          style={{ background: '#F0FCFD', border: '1px solid #DDF7F9', color: '#022C33', fontWeight: 700, cursor: 'pointer', fontSize: '0.76rem', padding: '0.35rem 0.78rem', borderRadius: 999 }}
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
                <option value="return">Round trip (Return)</option>
                <option value="group">Group booking (5+ seats · 5% off)</option>
              </select>
            </div>
            <div>
              <label className="nv-label">Vehicle type</label>
              <select className="nv-select" value={intercityVehicle} onChange={(e) => setIntercityVehicle(e.target.value as typeof intercityVehicle)}>
                <option value="all">Any vehicle</option>
                <option value="sienna">Toyota Sienna (5-Seater)</option>
                <option value="bus12">12-Seater Bus</option>
                <option value="peugeot406">Peugeot 406 (3-Seater)</option>
              </select>
            </div>
            <div>
              <label className="nv-label">From</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="nv-input" value={fromParkLabel} readOnly style={{ fontWeight: 700 }} />
                <button
                  type="button"
                  title="Swap cities"
                  onClick={() => setFromCity(fromCity === 'Jos' ? 'Abuja' : 'Jos')}
                  style={{ flexShrink: 0, width: 44, height: 46, borderRadius: 12, border: '1.5px dashed #A5EDF2', background: '#F0FCFD', color: '#005F6B', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <ArrowLeftRight size={15} />
                </button>
              </div>
            </div>
            <div>
              <label className="nv-label">To</label>
              <input className="nv-input" value={toParkLabel} readOnly style={{ fontWeight: 700 }} />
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
              background: '#F0FCFD',
              border: '1px solid #A5EDF2',
              borderRadius: 14,
              padding: '0.78rem 0.95rem',
              display: 'grid',
              gap: '0.55rem'
            }}
          >
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700, color: '#022C33' }}>
              <input
                type="checkbox"
                checked={intercityCityRide}
                onChange={(e) => setIntercityCityRide(e.target.checked)}
              />
              Add City Ride pickup from your street to {fromParkLabel} (₦300/km · added to checkout)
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
                          border: '1px solid #A5EDF2',
                          background: '#FFFFFF',
                          color: '#022C33',
                          cursor: 'pointer',
                          fontWeight: 600
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
                {mappedPostal ? (
                  <div style={{ fontSize: '0.79rem', fontWeight: 700, color: '#005F6B' }}>
                    Matched: {mappedPostal.label} (Postal {mappedPostal.postalCode}) · {previewPickupKm} km to {fromParkLabel} →{' '}
                    <strong className="nv-mono" style={{ color: '#DC1E2B' }}>+₦{previewPickupFee.toLocaleString()}</strong> (added to checkout)
                  </div>
                ) : (
                  intercityPickupLocation.trim().length >= 3 && (
                    <div style={{ fontSize: '0.76rem', color: '#4A6368' }}>
                      Tip: Mention your neighborhood or nearest junction (e.g. {fromCity === 'Jos' ? 'Rayfield, Dadin Kowa, Tudun Wada, Lamingo, Bukuru' : 'Wuse II, Maitama, Garki, Gwarinpa, Lokogoma'}) so we can auto-match your postal code.
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <span className="nv-badge">6 daily departures · Live seat map</span>
            <button type="submit" className="nv-btn nv-btn-primary">
              Search Departures &amp; Pick Seat <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {category === 'shuttle' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', gap: '0.75rem', alignItems: 'end' }}>
          <div>
            <label className="nv-label">Route</label>
            <select className="nv-select" value={shuttleDirection} onChange={(e) => setShuttleDirection(e.target.value as typeof shuttleDirection)}>
              <option value="jos_bukuru">Terminus (Jos) → Bukuru Express / Gyel</option>
              <option value="bukuru_jos">Bukuru Express / Gyel → Terminus (Jos)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Seats (₦200 per drop)</label>
            <select className="nv-select" value={shuttleSeats} onChange={(e) => setShuttleSeats(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>{n} {n === 1 ? 'seat' : 'seats'} — ₦{(n * 200).toLocaleString()}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Pick Shuttle Time &amp; Seat <ChevronRight size={16} />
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
              <option value="doorstep_pickup">City Ride Pickup to Inter-City Park (₦300/km)</option>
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
              <option value="Abuja">Abuja — Nnamdi Azikiwe Int&apos;l (ABV)</option>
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
            <label className="nv-label">Vehicle class</label>
            <select className="nv-select" value={hireOption} onChange={(e) => setHireOption(e.target.value as typeof hireOption)}>
              <option value="sienna">Toyota Sienna (5 + Driver)</option>
              <option value="shuttle">7-Seater Metro Shuttle (7 + Driver)</option>
              <option value="bus12">12-Seater Bus (12 + Driver)</option>
              <option value="peugeot406">Peugeot 406 (3 + Driver)</option>
            </select>
          </div>
          <button type="submit" className="nv-btn nv-btn-primary">
            Request Charter Quote <ChevronRight size={16} />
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
              <option value="cargo_hijet">Cargo · Hi-Jet &amp; Truck</option>
              <option value="doorstep_parcel">Doorstep Parcel Pickup &amp; Drop-off</option>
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
    <div style={{ display: 'grid', gap: '2.75rem' }}>
      {/* 1. Split Hero Section */}
      <section
        style={{
          background: 'linear-gradient(155deg, #DEF7FA 0%, #F2FCFD 52%, #F7FCFC 100%)',
          border: '1px solid #DDF7F9',
          borderRadius: 28,
          padding: 'clamp(1.5rem, 4vw, 2.75rem)',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div className="nv-hero-grid">
          <div style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span
                style={{
                  background: '#022C33',
                  color: '#FFFFFF',
                  padding: '0.32rem 0.8rem',
                  borderRadius: 999,
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em'
                }}
              >
                NOV-ARA GLOBAL GROUP
              </span>
              <span
                style={{
                  background: '#F5C542',
                  color: '#022C33',
                  padding: '0.32rem 0.8rem',
                  borderRadius: 999,
                  fontSize: '0.7rem',
                  fontWeight: 900,
                  letterSpacing: '0.08em'
                }}
              >
                ABUJA &amp; JOS
              </span>
            </div>

            <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.18em', color: '#007B84' }}>
              A NEW ERA. A GLOBAL LEGACY.
            </div>

            <h1
              className="nv-display"
              style={{
                margin: 0,
                fontSize: 'clamp(2.35rem, 5.2vw, 3.6rem)',
                fontWeight: 900,
                color: '#022C33',
                lineHeight: 0.98
              }}
            >
              NEED A{' '}
              <span
                style={{
                  fontStyle: 'italic',
                  background: 'linear-gradient(95deg, #005F6B 0%, #0097A1 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent'
                }}
              >
                RIDE?
              </span>
            </h1>

            <p style={{ margin: 0, color: '#334E53', fontSize: '1.02rem', lineHeight: 1.58, maxWidth: 490 }}>
              Reliable transport across <strong>Jos, Bukuru &amp; Abuja</strong> — backed by live seat selection, street-matched City Ride pickup, and instant QR tickets.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', marginTop: 4 }}>
              <a href="#booking-console" className="nv-btn nv-btn-primary">
                Book Your Ride Now <ChevronRight size={16} />
              </a>
              <a
                href="tel:+2349118271561"
                className="nv-btn nv-btn-outline nv-mono"
                style={{ fontSize: '0.84rem', borderColor: '#A5EDF2' }}
              >
                <Phone size={15} color="#007B84" /> 09118271561
              </a>
            </div>
          </div>

          {/* Right Branded Fleet Showcase Card */}
          <div
            style={{
              background: 'linear-gradient(145deg, #022C33 0%, #03414B 60%, #005F6B 100%)',
              borderRadius: 24,
              padding: '1.35rem',
              color: '#FFFFFF',
              boxShadow: '0 20px 44px rgba(2, 44, 51, 0.22)',
              display: 'grid',
              gap: '1rem',
              border: '1px solid rgba(165, 237, 242, 0.22)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0.32rem 0.78rem',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.12)',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  color: '#DDF7F9'
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#29D3DC' }} />
                Jos Metro Shuttle: 6AM – 1AM
              </span>
              <span className="nv-mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#F5C542' }}>
                OLD AIRPORT PARK · UTAKO
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.65rem' }}>
              {[
                { name: 'Toyota Sienna', cap: '5 + Driver', fare: '₦22,000', tag: 'Express' },
                { name: '12-Seater Bus', cap: '12 + Driver', fare: '₦16,000', tag: 'Daily Coach' },
                { name: 'Peugeot 406', cap: '3 + Driver', fare: '₦25,000', tag: 'Executive' },
                { name: 'Metro Shuttle', cap: '7 + Driver', fare: '₦200 / drop', tag: 'Jos–Bukuru' }
              ].map((v) => (
                <div
                  key={v.name}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(165, 237, 242, 0.16)',
                    borderRadius: 14,
                    padding: '0.78rem 0.85rem',
                    display: 'grid',
                    gap: 3
                  }}
                >
                  <div style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.08em', color: '#29D3DC' }}>
                    {v.tag.toUpperCase()}
                  </div>
                  <div className="nv-display" style={{ fontWeight: 800, fontSize: '0.95rem', color: '#FFFFFF' }}>
                    {v.name}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: '#DDF7F9', marginTop: 2 }}>
                    <span>{v.cap}</span>
                    <strong className="nv-mono" style={{ color: '#F5C542' }}>{v.fare}</strong>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '0.75rem', fontSize: '0.76rem' }}>
              <span style={{ color: '#DDF7F9', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={15} color="#F5C542" /> Paystack Verified · Instant QR Pass
              </span>
              <Link to="/manage" style={{ color: '#F5C542', fontWeight: 700, textDecoration: 'underline' }}>
                Verify Ticket →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Unified Interactive Booking Console (Our 6-Icon Service Grid + Expandable Forms) */}
      <section
        id="booking-console"
        style={{
          background: '#FFFFFF',
          borderRadius: 24,
          border: '1.5px solid #DDF7F9',
          boxShadow: '0 18px 42px rgba(2, 44, 51, 0.08)',
          overflow: 'hidden'
        }}
      >
        <div
          style={{
            background: '#022C33',
            color: '#FFFFFF',
            padding: '0.9rem 1.35rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00B5BF' }} />
            <span className="nv-display" style={{ fontWeight: 800, fontSize: '0.96rem' }}>
              Select a Service to Book
            </span>
          </div>
          <span style={{ fontSize: '0.76rem', color: '#A5EDF2', fontWeight: 600 }}>
            Guest checkout enabled · Sign in to earn 10 rides = 1 free ride
          </span>
        </div>

        <div style={{ padding: '1.25rem' }}>
          <div className="nv-service-grid">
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
                          width: 46,
                          height: 46,
                          borderRadius: 14,
                          background: tile.tint,
                          color: tile.accent,
                          display: 'grid',
                          placeItems: 'center'
                        }}
                      >
                        {tile.icon}
                      </div>
                      {tile.badge && (
                        <span className="nv-mono" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#007B84' }}>
                          {tile.badge}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'grid', gap: 2 }}>
                      <div className="nv-display" style={{ fontWeight: 800, fontSize: '1.02rem', color: '#022C33' }}>{tile.label}</div>
                      <div style={{ fontSize: '0.81rem', color: '#4A6368', lineHeight: 1.4 }}>{tile.desc}</div>
                    </div>
                  </button>
                  {isOpen && renderServiceMenu(tile.id)}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Live Route Network */}
      <section id="routes" style={{ display: 'grid', gap: '1.1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.85rem' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#0097A1' }}>
              LIVE ROUTE NETWORK
            </div>
            <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: 'clamp(1.5rem, 3vw, 2rem)', fontWeight: 900, color: '#022C33' }}>
              Daily Departures &amp; Fixed Naira Fares
            </h2>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All Routes (${ROUTE_CARDS.length})` },
              { id: 'interstate', label: 'Interstate (4)' },
              { id: 'within', label: 'Within-State (2)' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRouteTab(tab.id as typeof routeTab)}
                style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: 999,
                  border: routeTab === tab.id ? '1.5px solid #022C33' : '1.5px solid #DDF7F9',
                  background: routeTab === tab.id ? '#022C33' : '#FFFFFF',
                  color: routeTab === tab.id ? '#FFFFFF' : '#022C33',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {filteredRoutes.map((r) => (
            <div
              key={r.id}
              className="nv-card"
              style={{
                padding: '1rem 1.25rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.85rem'
              }}
            >
              <div style={{ display: 'grid', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={`nv-badge ${r.kind === 'interstate' ? 'nv-badge-red' : 'nv-badge-green'}`}>
                    {r.kind === 'interstate' ? 'INTERSTATE' : 'WITHIN-STATE'}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4A6368' }}>{r.tier}</span>
                </div>
                <div className="nv-display" style={{ fontSize: '1.08rem', fontWeight: 800, color: '#022C33' }}>
                  {r.from} <span style={{ color: '#0097A1' }}>━━▸</span> {r.to}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#4A6368' }}>{r.meta}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.08em', color: '#4A6368' }}>PER SEAT</div>
                  <div className="nv-mono" style={{ fontSize: '1.12rem', fontWeight: 800, color: '#022C33' }}>{r.fare}</div>
                </div>
                <Link to={r.toUrl} className="nv-btn nv-btn-navy" style={{ minHeight: 42, padding: '0.5rem 1.05rem', fontSize: '0.82rem' }}>
                  Book Seat <ChevronRight size={15} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Dark Petrol-Teal Services Bento Grid */}
      <section
        id="services"
        style={{
          background: '#022C33',
          color: '#FFFFFF',
          borderRadius: 26,
          padding: 'clamp(1.5rem, 4vw, 2.5rem)',
          display: 'grid',
          gap: '1.35rem'
        }}
      >
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#29D3DC' }}>
            EVERY JOURNEY COVERED
          </div>
          <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: 'clamp(1.5rem, 3vw, 2rem)', fontWeight: 900, color: '#FFFFFF' }}>
            Built for Daily Commuters &amp; Executive Travel
          </h2>
        </div>

        <div className="nv-grid-2">
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(0,181,191,0.22) 0%, rgba(3,65,75,0.65) 100%)',
              border: '1px solid rgba(165, 237, 242, 0.25)',
              borderRadius: 20,
              padding: '1.35rem',
              display: 'grid',
              gap: '0.6rem'
            }}
          >
            <span className="nv-mono" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#F5C542' }}>JOS ↔ BUKURU • ₦200 / DROP</span>
            <h3 className="nv-display" style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800 }}>Jos City Metro Shuttle &amp; Park Pickup</h3>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'rgba(255,255,255,0.8)', lineHeight: 1.55 }}>
              7-seater shuttles running 6AM – 1AM daily plus Bolt-style City Ride pickup from your street straight to Old Airport Park at ₦300/km.
            </p>
            <Link to="/intercity?trip=trip-jos-bukuru-shuttle-1" style={{ color: '#29D3DC', fontWeight: 700, fontSize: '0.84rem', marginTop: 4 }}>
              Book Metro Shuttle →
            </Link>
          </div>

          <div
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(165, 237, 242, 0.18)',
              borderRadius: 20,
              padding: '1.35rem',
              display: 'grid',
              gap: '0.6rem'
            }}
          >
            <span className="nv-mono" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#29D3DC' }}>OLD AIRPORT PARK ⇄ UTAKO</span>
            <h3 className="nv-display" style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800 }}>Jos ⇄ Abuja Express &amp; Coach</h3>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'rgba(255,255,255,0.8)', lineHeight: 1.55 }}>
              Choose Toyota Sienna, 12-Seater Bus, or Peugeot 406 across 6 daily departures in each direction with live seat picking and QR boarding passes.
            </p>
            <Link to="/intercity" style={{ color: '#F5C542', fontWeight: 700, fontSize: '0.84rem', marginTop: 4 }}>
              View Departures →
            </Link>
          </div>
        </div>

        <div className="nv-grid-4">
          {[
            { title: 'Airport Pickup & Drop-Off', desc: 'Abuja (ABV) & Jos (JOS) flight-tracked transfers.', to: '/airport' },
            { title: 'Bolt-Style City Rides', desc: 'Instant on-demand rides across Jos & Abuja.', to: '/ride' },
            { title: 'Private Car Hire', desc: 'Full-vehicle Sienna, Bus, or 406 with chauffeur.', to: '/charter' },
            { title: 'Logistics & Dispatch', desc: 'Same-day bikes, inter-city parcels & cargo.', to: '/delivery' }
          ].map((item) => (
            <Link
              key={item.title}
              to={item.to}
              style={{
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(165, 237, 242, 0.14)',
                borderRadius: 16,
                padding: '1rem 1.05rem',
                display: 'grid',
                gap: 5
              }}
            >
              <div className="nv-display" style={{ fontWeight: 800, fontSize: '0.96rem', color: '#FFFFFF' }}>{item.title}</div>
              <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.72)', lineHeight: 1.45 }}>{item.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Interactive Fleet Showroom with Live Seat-Map Preview */}
      <section id="fleet" style={{ display: 'grid', gap: '1.15rem' }}>
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#0097A1' }}>
            INTERACTIVE FLEET SHOWROOM
          </div>
          <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: 'clamp(1.5rem, 3vw, 2rem)', fontWeight: 900, color: '#022C33' }}>
            Inspect Our Vehicles &amp; Exact Cabin Layouts
          </h2>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {FLEET_SHOWROOM.map((f) => {
            const active = f.id === activeFleet.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFleetId(f.id)}
                style={{
                  padding: '0.52rem 1rem',
                  borderRadius: 999,
                  border: active ? '1.5px solid #022C33' : '1.5px solid #DDF7F9',
                  background: active ? '#022C33' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#022C33',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                {f.name}
              </button>
            );
          })}
        </div>

        <div className="nv-card nv-grid-2" style={{ alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="nv-badge">{activeFleet.tier}</span>
              <span className="nv-badge nv-badge-amber">{activeFleet.seats} Passenger Seats + Driver</span>
            </div>
            <h3 className="nv-display" style={{ margin: 0, fontSize: '1.45rem', fontWeight: 900, color: '#022C33' }}>
              {activeFleet.name}
            </h3>
            <p style={{ margin: 0, color: '#4A6368', fontSize: '0.9rem', lineHeight: 1.6 }}>
              {activeFleet.desc}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {activeFleet.amenities.map((a) => (
                <span key={a} className="nv-badge" style={{ background: '#F0FCFD', fontWeight: 600 }}>
                  <Check size={12} color="#0097A1" /> {a}
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#4A6368' }}>STANDARD FARE:</span>
              <span className="nv-mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: '#022C33' }}>{activeFleet.fareLabel}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
              <Link to={activeFleet.bookTo} className="nv-btn nv-btn-primary">
                Book a Seat <ChevronRight size={15} />
              </Link>
              <Link to={activeFleet.charterTo} className="nv-btn nv-btn-outline">
                Charter Full Vehicle
              </Link>
            </div>
          </div>

          {/* Live Cabin Seat Preview */}
          <div
            style={{
              background: '#F7FCFC',
              border: '1.5px solid #A5EDF2',
              borderRadius: '30px 30px 18px 18px',
              padding: '1.1rem 1.15rem',
              maxWidth: 360,
              width: '100%',
              margin: '0 auto',
              display: 'grid',
              gap: '0.6rem'
            }}
          >
            <div
              className="nv-mono"
              style={{
                textAlign: 'center',
                fontSize: '0.67rem',
                fontWeight: 700,
                letterSpacing: '0.09em',
                color: '#005F6B',
                borderBottom: '1.5px dashed #A5EDF2',
                paddingBottom: '0.45rem'
              }}
            >
              ▲ FRONT WINDSHIELD · {activeFleet.seats} + DRIVER ▲
            </div>
            {activeFleet.rows.map((row, rIdx) => (
              <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: `repeat(${row.length}, 1fr)`, gap: '0.45rem' }}>
                {row.map((cell, cIdx) => {
                  if (cell === 'DRV') {
                    return (
                      <div
                        key={`drv-${cIdx}`}
                        style={{
                          background: '#022C33',
                          color: '#FFFFFF',
                          borderRadius: 10,
                          padding: '0.55rem 0.25rem',
                          textAlign: 'center',
                          fontSize: '0.72rem',
                          fontWeight: 800
                        }}
                      >
                        DRV
                        <div style={{ fontSize: '0.6rem', color: '#F5C542' }}>Driver</div>
                      </div>
                    );
                  }
                  if (cell === 'GAP') {
                    return (
                      <div
                        key={`gap-${cIdx}`}
                        style={{
                          border: '1px dashed #A5EDF2',
                          borderRadius: 10,
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: '0.62rem',
                          color: '#4A6368',
                          fontWeight: 700
                        }}
                      >
                        AISLE
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`seat-${cell}`}
                      style={{
                        background: '#FFFFFF',
                        border: '1.5px solid #0097A1',
                        borderRadius: 10,
                        padding: '0.55rem 0.25rem',
                        textAlign: 'center',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                        color: '#022C33'
                      }}
                    >
                      #{cell}
                      <div style={{ fontSize: '0.6rem', color: '#007B84', fontWeight: 600 }}>Open</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Landmark-First Park & Terminal Cards */}
      <section id="terminals" style={{ display: 'grid', gap: '1.1rem' }}>
        <div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#0097A1' }}>
            PARKS &amp; BOARDING HUBS
          </div>
          <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: 'clamp(1.5rem, 3vw, 2rem)', fontWeight: 900, color: '#022C33' }}>
            Jos Old Airport Park &amp; Abuja Utako Terminal
          </h2>
        </div>

        <div className="nv-grid-3">
          {[
            {
              city: 'JOS (PLATEAU)',
              name: 'Novara Jos Park (Old Airport)',
              address: 'Old Airport Junction, Jos South, Plateau State',
              landmark: 'Postal 930253 · Main Jos ⇄ Abuja boarding & City Ride pickup hub',
              hours: '5:30 AM – 8:00 PM'
            },
            {
              city: 'ABUJA (FCT)',
              name: 'Novara Abuja Terminal (Utako)',
              address: 'Obafemi Awolowo Way, Utako District, Abuja FCT',
              landmark: 'Postal 900108 · Opposite Utako Modern Market · Parcel desk',
              hours: '5:30 AM – 8:00 PM'
            },
            {
              city: 'JOS–BUKURU',
              name: 'Metro Shuttle Corridor',
              address: 'Terminus / Ahmadu Bello Way ⇄ Bukuru Express / Gyel',
              landmark: 'Fixed ₦200 / drop · 7-Seater Shuttle running daily',
              hours: '6:00 AM – 1:00 AM'
            }
          ].map((hub) => (
            <div key={hub.name} className="nv-card" style={{ display: 'grid', gap: '0.45rem', alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                <span className="nv-badge">{hub.city}</span>
                <span className="nv-mono" style={{ fontSize: '0.72rem', color: '#4A6368', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} color="#0097A1" /> {hub.hours}
                </span>
              </div>
              <h3 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: '1.05rem', fontWeight: 800, color: '#022C33' }}>
                {hub.name}
              </h3>
              <div style={{ fontSize: '0.84rem', color: '#0D1F23', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <MapPin size={15} color="#DC1E2B" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{hub.address}</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#4A6368', lineHeight: 1.45 }}>{hub.landmark}</div>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Rider Stories & FAQ Accordion */}
      <section className="nv-grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#0097A1' }}>
              RIDER STORIES
            </div>
            <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: '1.5rem', fontWeight: 900, color: '#022C33' }}>
              Trusted Across Plateau &amp; FCT
            </h2>
          </div>
          {[
            {
              quote: 'Booked my 6:30 AM Sienna seat from Old Airport Park, added City Ride pickup from Rayfield, and paid once on Paystack. Smooth from doorstep to Utako.',
              author: 'Chidinma O.',
              meta: 'Jos → Abuja • Toyota Sienna'
            },
            {
              quote: 'The ₦200 Jos–Bukuru shuttle saves me every morning. QR ticket scans in two seconds with no argument.',
              author: 'Danjuma G.',
              meta: 'Terminus ↔ Bukuru • Metro Shuttle'
            },
            {
              quote: 'Clean Peugeot 406, punctual departure, and zero hassle booking without creating an account first.',
              author: 'Ibrahim S.',
              meta: 'Abuja → Jos • Peugeot 406'
            }
          ].map((story) => (
            <div key={story.author} className="nv-card" style={{ padding: '1rem 1.15rem', display: 'grid', gap: '0.45rem' }}>
              <div style={{ display: 'flex', gap: 2 }}>
                {[0, 1, 2, 3, 4].map((s) => (
                  <Star key={s} size={13} fill="#F5C542" color="#F5C542" />
                ))}
              </div>
              <p style={{ margin: 0, fontSize: '0.86rem', color: '#0D1F23', lineHeight: 1.55 }}>&ldquo;{story.quote}&rdquo;</p>
              <div style={{ fontSize: '0.76rem', color: '#4A6368', fontWeight: 700 }}>
                {story.author} · <span style={{ color: '#007B84' }}>{story.meta}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gap: '0.85rem' }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.16em', color: '#0097A1' }}>
              FREQUENTLY ASKED
            </div>
            <h2 className="nv-display" style={{ margin: '0.2rem 0 0', fontSize: '1.5rem', fontWeight: 900, color: '#022C33' }}>
              Quick Answers Before You Board
            </h2>
          </div>
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="nv-card" style={{ padding: '0.9rem 1.1rem' }}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    style={{
                      width: '100%',
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontFamily: 'inherit',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      color: '#022C33'
                    }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown size={17} color="#0097A1" style={{ flexShrink: 0, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s ease' }} />
                  </button>
                  {isOpen && (
                    <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: '#4A6368', lineHeight: 1.55 }}>
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Pre-Footer CTA Banner */}
      <section
        style={{
          background: 'linear-gradient(120deg, #022C33 0%, #03414B 60%, #005F6B 100%)',
          color: '#FFFFFF',
          borderRadius: 24,
          padding: 'clamp(1.5rem, 3.5vw, 2.25rem)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1.25rem'
        }}
      >
        <div style={{ display: 'grid', gap: '0.35rem' }}>
          <div style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.14em', color: '#29D3DC' }}>
            ONLINE &amp; OFFLINE BOOKING · ABUJA &amp; JOS
          </div>
          <h2 className="nv-display" style={{ margin: 0, fontSize: 'clamp(1.45rem, 3vw, 2rem)', fontWeight: 900 }}>
            Ready to Roll? Call{' '}
            <a href="tel:+2349118271561" className="nv-mono" style={{ color: '#F5C542' }}>09118271561</a>
            {' · '}
            <a href="tel:+2347066500214" className="nv-mono" style={{ color: '#F5C542' }}>07066500214</a>
          </h2>
          {(!user || user.isGuest) && (
            <div style={{ fontSize: '0.84rem', color: '#DDF7F9' }}>
              Sign in anytime to track your bookings and earn 1 free ride after 10 completed trips.
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          <a href="#booking-console" className="nv-btn nv-btn-primary">
            Book Online Now <ChevronRight size={16} />
          </a>
          <a
            href="https://wa.me/2349118271561?text=Hello%20Novara%20Ride%2C%20I%20want%20to%20book%20a%20ride."
            target="_blank"
            rel="noreferrer"
            className="nv-btn nv-btn-outline"
          >
            WhatsApp Us
          </a>
        </div>
      </section>
    </div>
  );
};
