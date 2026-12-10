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
  ChevronRight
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
    </div>
  );
};
