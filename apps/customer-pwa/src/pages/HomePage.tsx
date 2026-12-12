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
  Check,
  Clock,
  MapPin,
  Phone,
  Star
} from 'lucide-react';
import { AuthUser } from '../api';
import { TERMINAL_COORDS, DOORSTEP_RATE_PER_KM, calcRoadKm, matchStreetToPostal, suggestAreas } from '../postalCodes';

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
    label: 'Car Hire',
    desc: 'Private chauffeur charter',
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
    tier: 'Inter-City Express',
    seats: 5,
    fareLabel: '₦22,000 / seat',
    desc: 'Spacious 5-passenger minivan with cold A/C, individual window seats and a generous luggage bay for Jos ⇄ Abuja.',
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
    tier: 'Inter-City Coach',
    seats: 12,
    fareLabel: '₦16,000 / seat',
    desc: 'Dependable high-roof 12-seater for group and daily commuter departures between Jos Old Airport Park and Utako.',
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
    tier: 'Executive Sedan',
    seats: 3,
    fareLabel: '₦25,000 / seat',
    desc: 'Fast, quiet 3-passenger saloon with extra rear legroom — ideal for business travellers on direct Jos ⇄ Abuja runs.',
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
    tier: 'Jos–Bukuru Metro',
    seats: 7,
    fareLabel: '₦200 / drop',
    desc: 'Frequent fixed-fare Jos–Bukuru city shuttle running 6:00 AM to 1:00 AM with instant seat reservation and QR boarding.',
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

const ROUTE_CARDS: Array<{
  id: string;
  kind: 'interstate' | 'within';
  tier: string;
  from: string;
  to: string;
  meta: string;
  fare: string;
  fareUnit: string;
  toUrl: string;
}> = [
  {
    id: 'r-jos-abj-sienna',
    kind: 'interstate',
    tier: 'Morning & Midday Express',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '6:30 AM · 11:30 AM · Toyota Sienna (5 + driver) · ~3h 45m',
    fare: '₦22,000',
    fareUnit: 'per seat',
    toUrl: '/intercity?from=Jos&vehicle=sienna'
  },
  {
    id: 'r-jos-abj-bus',
    kind: 'interstate',
    tier: 'Daily Coach',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '8:00 AM · 1:30 PM · 12-Seater Bus (12 + driver) · ~4h 00m',
    fare: '₦16,000',
    fareUnit: 'per seat',
    toUrl: '/intercity?from=Jos&vehicle=bus12'
  },
  {
    id: 'r-jos-abj-406',
    kind: 'interstate',
    tier: 'Executive Saloon',
    from: 'Jos (Old Airport Park)',
    to: 'Abuja (Utako Terminal)',
    meta: '9:30 AM · 3:30 PM · Peugeot 406 (3 + driver) · ~3h 35m',
    fare: '₦25,000',
    fareUnit: 'per seat',
    toUrl: '/intercity?from=Jos&vehicle=peugeot406'
  },
  {
    id: 'r-abj-jos',
    kind: 'interstate',
    tier: 'Abuja Return Departures',
    from: 'Abuja (Utako Terminal)',
    to: 'Jos (Old Airport Park)',
    meta: '7:00 AM – 4:00 PM · Sienna, 12-Seater Bus & Peugeot 406',
    fare: '₦16,000 – ₦25,000',
    fareUnit: 'per seat',
    toUrl: '/intercity?from=Abuja'
  },
  {
    id: 'r-jos-shuttle',
    kind: 'within',
    tier: 'Metro Shuttle',
    from: 'Terminus (Jos)',
    to: 'Bukuru Express / Gyel',
    meta: '6:30 AM – 7:30 PM · 7-Seater Metro Shuttle · Fixed drop fare',
    fare: '₦200',
    fareUnit: 'per drop',
    toUrl: '/intercity?trip=trip-jos-bukuru-shuttle-1'
  },
  {
    id: 'r-city-ride',
    kind: 'within',
    tier: 'On-Demand City Ride',
    from: 'Your Street / Estate',
    to: 'Old Airport Park or Citywide',
    meta: 'Jos & Abuja · Street-matched pickup · ₦300/km add-on at checkout',
    fare: '₦300',
    fareUnit: 'per km',
    toUrl: '/ride'
  }
];

const PARK_HUBS = [
  {
    city: 'Jos (Plateau)',
    name: 'Novara Jos Park (Old Airport)',
    address: 'Old Airport Junction, Jos South, Plateau State',
    landmark: 'Postal 930253 · Main Jos ⇄ Abuja boarding & City Ride pickup hub',
    hours: '5:30 AM – 8:00 PM'
  },
  {
    city: 'Abuja (FCT)',
    name: 'Novara Abuja Terminal (Utako)',
    address: 'Obafemi Awolowo Way, Utako District, Abuja FCT',
    landmark: 'Postal 900108 · Opposite Utako Modern Market · Parcel desk',
    hours: '5:30 AM – 8:00 PM'
  },
  {
    city: 'Jos–Bukuru',
    name: 'Metro Shuttle Corridor',
    address: 'Terminus / Ahmadu Bello Way ⇄ Bukuru Express / Gyel',
    landmark: 'Fixed ₦200 / drop · 7-Seater Shuttle running daily',
    hours: '6:00 AM – 1:00 AM'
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
    q: 'Where is the Novara Jos Park located?',
    a: 'Our Jos departure park is at Novara Jos Park, Old Airport Junction, Jos South (Postal 930253). In Abuja, we operate from Novara Abuja Terminal, Obafemi Awolowo Way, Utako.'
  },
  {
    q: 'How does the City Ride pickup add-on work when booking Inter-City?',
    a: 'Tick "Add City Ride pickup" and type your street, area or landmark (like Rayfield, Zaramaganda, Rantya, Bukuru, Wuse 2 or Gwarinpa). We match your postal code, calculate the road distance to the park at ₦300/km, and add it to your checkout total.'
  },
  {
    q: 'Can I pick my exact seat and book for a group?',
    a: 'Yes. Pick your departure time and tap your exact seat(s) on the live cabin map. Booking 5 or more seats automatically applies a 5% group discount.'
  },
  {
    q: 'Do I need to create an account to book a trip?',
    a: 'No — guest checkout works in under a minute and issues an instant QR boarding ticket. If you sign in, every 10 completed rides earn you 1 free ride.'
  },
  {
    q: 'How do I reach dispatch if I need help?',
    a: 'Call or WhatsApp Novara Rides Line on 09118271561 or 07066500214, or email novaraglobalgrouphq@gmail.com.'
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
  const activeFleet = FLEET_SHOWROOM.find((f) => f.id === activeFleetId) || FLEET_SHOWROOM[0];
  const filteredRoutes = ROUTE_CARDS.filter((r) => routeTab === 'all' || r.kind === routeTab);

  const toCity = fromCity === 'Jos' ? 'Abuja' : 'Jos';
  const fromParkLabel = fromCity === 'Jos' ? 'Jos Park (Old Airport)' : 'Abuja Terminal (Utako)';
  const toParkLabel = toCity === 'Jos' ? 'Jos Park (Old Airport)' : 'Abuja Terminal (Utako)';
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
                <option value="sienna">Toyota Sienna (5-Seater)</option>
                <option value="bus12">12-Seater Bus</option>
                <option value="peugeot406">Peugeot 406 (3-Seater)</option>
              </select>
            </div>
            <div>
              <label className="nv-label">From</label>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input className="nv-input" value={fromParkLabel} readOnly style={{ fontWeight: 600 }} />
                <button
                  type="button"
                  title="Swap cities"
                  onClick={() => setFromCity(fromCity === 'Jos' ? 'Abuja' : 'Jos')}
                  style={{ flexShrink: 0, width: 44, height: 46, borderRadius: 12, border: '1px solid rgba(28,25,23,0.14)', background: '#FCF9F4', color: '#78350F', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <ArrowLeftRight size={15} />
                </button>
              </div>
            </div>
            <div>
              <label className="nv-label">To</label>
              <input className="nv-input" value={toParkLabel} readOnly style={{ fontWeight: 600 }} />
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

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="submit" className="nv-btn nv-btn-primary">
              Continue <ChevronRight size={16} />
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
            Pick Shuttle Seat <ChevronRight size={16} />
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
            <label className="nv-label">Vehicle class</label>
            <select className="nv-select" value={hireOption} onChange={(e) => setHireOption(e.target.value as typeof hireOption)}>
              <option value="sienna">Toyota Sienna (5 + Driver)</option>
              <option value="shuttle">7-Seater Metro Shuttle (7 + Driver)</option>
              <option value="bus12">12-Seater Bus (12 + Driver)</option>
              <option value="peugeot406">Peugeot 406 (3 + Driver)</option>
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
    <div style={{ display: 'grid', gap: '2rem', maxWidth: 900, margin: '0 auto' }}>
      {/* Warm Human Editorial Welcome */}
      <section style={{ display: 'grid', gap: '0.6rem', maxWidth: 620 }}>
        <h1
          className="nv-display"
          style={{
            margin: 0,
            fontSize: 'clamp(1.85rem, 4vw, 2.55rem)',
            fontWeight: 800,
            color: '#1A1715',
            lineHeight: 1.12
          }}
        >
          Travel between Jos, Bukuru &amp; Abuja — simply.
        </h1>
        <p style={{ margin: 0, color: '#6C635B', fontSize: '1rem', lineHeight: 1.6 }}>
          Choose the service you need below. Book as a guest in under a minute, or sign in to earn a free ride after 10 trips.
        </p>
      </section>

      {/* Spacious 3x2 (2x3 mobile) Editorial Service Grid */}
      <section className="nv-service-grid">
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
      <section id="routes" style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.85rem' }}>
          <SectionHeading eyebrow="Route network" title="Daily departures & fixed Naira fares" />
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

        <div style={{ display: 'grid', gap: '0.7rem' }}>
          {filteredRoutes.map((r) => (
            <div
              key={r.id}
              className="nv-card"
              style={{ padding: '1rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.85rem' }}
            >
              <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className={r.kind === 'interstate' ? 'nv-badge nv-badge-amber' : 'nv-badge'}>
                    {r.kind === 'interstate' ? 'Interstate' : 'Within-State'}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#6C635B' }}>{r.tier}</span>
                </div>
                <div style={{ fontSize: '1.02rem', fontWeight: 700, color: '#1A1715' }}>
                  {r.from} <span style={{ color: '#C86D1F' }}>→</span> {r.to}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#6C635B' }}>{r.meta}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#6C635B', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{r.fareUnit}</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1A1715' }}>{r.fare}</div>
                </div>
                <Link to={r.toUrl} className="nv-btn nv-btn-navy" style={{ minHeight: 40, padding: '0.45rem 1rem', fontSize: '0.83rem' }}>
                  {r.id === 'r-city-ride' ? 'Book Ride' : 'Book Seat'} <ChevronRight size={15} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Fleet Showroom with Cabin Layout Preview */}
      <section id="fleet" style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <SectionHeading eyebrow="Our fleet" title="See each vehicle & its exact cabin layout" />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="tablist" aria-label="Fleet vehicles">
          {FLEET_SHOWROOM.map((f) => {
            const active = f.id === activeFleet.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFleetId(f.id)}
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

        <div className="nv-card nv-grid-2" style={{ alignItems: 'center' }}>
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
              <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#6C635B' }}>Standard fare:</span>
              <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#1A1715' }}>{activeFleet.fareLabel}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
              <Link to={activeFleet.bookTo} className="nv-btn nv-btn-primary">
                Book a Seat <ChevronRight size={15} />
              </Link>
              <Link to={activeFleet.charterTo} className="nv-btn nv-btn-outline">
                Charter Full Vehicle
              </Link>
            </div>
          </div>

          <div
            aria-label={`${activeFleet.name} cabin layout`}
            style={{ background: '#F7F3EC', borderRadius: 18, padding: '1rem', display: 'grid', gap: '0.45rem', border: '1px solid rgba(28,25,23,0.08)' }}
          >
            <div style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', color: '#6C635B', paddingBottom: '0.35rem', borderBottom: '1px dashed rgba(28,25,23,0.18)' }}>
              ▲ FRONT · {activeFleet.seats} + DRIVER
            </div>
            {activeFleet.rows.map((row, rIdx) => (
              <div key={rIdx} style={{ display: 'grid', gridTemplateColumns: `repeat(${row.length}, 1fr)`, gap: '0.45rem' }}>
                {row.map((cell, cIdx) => {
                  const base: React.CSSProperties = { borderRadius: 12, minHeight: 50, display: 'grid', placeItems: 'center', alignContent: 'center', fontSize: '0.8rem', fontWeight: 700 };
                  if (cell === 'DRV') {
                    return (
                      <div key={`drv-${cIdx}`} style={{ ...base, background: '#1C1917', color: '#FAF7F2' }}>
                        DRV
                        <span style={{ fontSize: '0.6rem', fontWeight: 600, color: '#FCD34D' }}>Driver</span>
                      </div>
                    );
                  }
                  if (cell === 'GAP') {
                    return (
                      <div key={`gap-${cIdx}`} style={{ ...base, fontSize: '0.6rem', fontWeight: 600, color: '#6B6258', letterSpacing: '0.08em' }}>
                        AISLE
                      </div>
                    );
                  }
                  return (
                    <div key={`seat-${cell}`} style={{ ...base, background: '#FFFFFF', color: '#1A1715', border: '1px solid rgba(28,25,23,0.12)' }}>
                      #{cell}
                      <span style={{ fontSize: '0.6rem', fontWeight: 600, color: '#9A4D12' }}>Open</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Parks & Boarding Hubs */}
      <section id="terminals" style={{ display: 'grid', gap: '1rem', scrollMarginTop: 90 }}>
        <SectionHeading eyebrow="Parks & boarding hubs" title="Jos Old Airport Park & Abuja Utako Terminal" />
        <div className="nv-grid-3">
          {PARK_HUBS.map((hub) => (
            <div key={hub.name} className="nv-card" style={{ display: 'grid', gap: '0.45rem', alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span className="nv-badge">{hub.city}</span>
                <span style={{ fontSize: '0.74rem', color: '#6C635B', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={12} color="#C86D1F" /> {hub.hours}
                </span>
              </div>
              <h3 style={{ margin: '0.2rem 0 0', fontSize: '1rem', fontWeight: 700, color: '#1A1715' }}>{hub.name}</h3>
              <div style={{ fontSize: '0.84rem', color: '#3F3A35', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                <MapPin size={15} color="#C86D1F" style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{hub.address}</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#6C635B', lineHeight: 1.45 }}>{hub.landmark}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Rider Stories & FAQ */}
      <section className="nv-grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'grid', gap: '0.8rem' }}>
          <SectionHeading eyebrow="Rider stories" title="Trusted across Plateau & FCT" />
          {RIDER_STORIES.map((story) => (
            <div key={story.author} className="nv-card" style={{ padding: '1rem 1.15rem', display: 'grid', gap: '0.45rem' }}>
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
                <div key={item.q} className="nv-card" style={{ padding: '0.9rem 1.1rem' }}>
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
                    <p style={{ margin: '0.6rem 0 0', fontSize: '0.84rem', color: '#6C635B', lineHeight: 1.55 }}>{item.a}</p>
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
