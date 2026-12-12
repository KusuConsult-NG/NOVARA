import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bus, Plane, Package, Briefcase, QrCode, CheckCircle2, Clock, ShieldCheck, MapPin } from 'lucide-react';
import { api } from '../api';
import { formatDateTime, formatLabel } from '../format';
import { NovaraMap } from '../components/NovaraMap';
import { ETicketCard, TicketBooking } from '../components/ETicketCard';
import { DOORSTEP_RATE_PER_KM, POSTAL_AREAS, TERMINAL_COORDS, calcRoadKm, resolvePostalCode, matchStreetToPostal, suggestAreas } from '../postalCodes';
import {
  TERMINALS,
  VEHICLE_CLASSES,
  VehicleFilterKey,
  getRouteDuration,
  getShortVehicleName,
  getVehicleAmenities as getClassAmenities,
  isWithinStateTrip,
  matchVehicleKey,
  terminalLabel,
  vehicleKeyFromType
} from '../network';

interface IntercityTrip {
  id: string;
  route_name: string;
  origin_city: string;
  origin_terminal: string;
  destination_city: string;
  destination_terminal: string;
  vehicle_type: string;
  departure_time: string;
  fare_ngn: number;
  total_seats: number;
  available_seats: number;
  booked_seats?: number[];
  female_seats?: number[];
  available_seat_numbers?: number[];
  driver_name?: string;
  driver_phone?: string;
  driver_rating?: number;
  vehicle_plate?: string;
  status: string;
}

function getSeatPositionLabel(seatNum: number, totalSeats: number): { short: string; detail: string } {
  // Peugeot 406: 3 passenger seats + Driver = 4
  if (totalSeats === 3) {
    switch (seatNum) {
      case 1:
        return { short: 'Front', detail: 'Front Co-Pilot · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 3:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  // Toyota Sienna: 5 passenger seats + Driver = 6
  if (totalSeats === 5) {
    switch (seatNum) {
      case 1:
        return { short: 'Front', detail: 'Front Co-Pilot · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Middle Row · Left Window' };
      case 3:
        return { short: 'Window', detail: 'Middle Row · Right Window' };
      case 4:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 5:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  // 7-Seater Metro Shuttle (Jos-Bukuru): 7 passenger seats + Driver = 8
  if (totalSeats === 7) {
    switch (seatNum) {
      case 1:
        return { short: 'Front', detail: 'Front Co-Pilot · Right Window' };
      case 2:
        return { short: 'Window', detail: 'Middle Row · Left Window' };
      case 3:
        return { short: 'Middle', detail: 'Middle Row · Center' };
      case 4:
        return { short: 'Window', detail: 'Middle Row · Right Window' };
      case 5:
        return { short: 'Window', detail: 'Rear Row · Left Window' };
      case 6:
        return { short: 'Middle', detail: 'Rear Row · Center' };
      case 7:
        return { short: 'Window', detail: 'Rear Row · Right Window' };
    }
  }
  // 12-Seater Bus: 12 passenger seats + Driver = 13 (Front 2 + Row2 3 + Row3 3 + Rear 4)
  if (totalSeats === 12) {
    if (seatNum === 1) return { short: 'Front', detail: 'Front Row · Center-Right' };
    if (seatNum === 2) return { short: 'Window', detail: 'Front Row · Right Window' };
    if (seatNum >= 3 && seatNum <= 5) {
      return {
        short: seatNum === 4 ? 'Middle' : 'Window',
        detail: `Row 2 · ${seatNum === 3 ? 'Left Window' : seatNum === 4 ? 'Center' : 'Right Window'}`
      };
    }
    if (seatNum >= 6 && seatNum <= 8) {
      return {
        short: seatNum === 7 ? 'Middle' : 'Window',
        detail: `Row 3 · ${seatNum === 6 ? 'Left Window' : seatNum === 7 ? 'Center' : 'Right Window'}`
      };
    }
    return {
      short: seatNum === 9 || seatNum === 12 ? 'Window' : 'Bench',
      detail: `Rear Row · Seat ${seatNum}`
    };
  }
  if (seatNum === 1) return { short: 'Front', detail: 'Front Row · Co-Pilot' };
  return { short: `Seat ${seatNum}`, detail: `Passenger Seat #${seatNum}` };
}

type CabinCell = { kind: 'driver' } | { kind: 'gap'; label: string } | { kind: 'seat'; seatNum: number };
interface CabinRow {
  label: string;
  cols: number;
  cells: CabinCell[];
}

function buildCabinRows(totalSeats: number): CabinRow[] {
  // Peugeot 406 (3 passengers + driver = 4)
  if (totalSeats === 3) {
    return [
      { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] },
      { label: 'Rear Cabin', cols: 3, cells: [{ kind: 'seat', seatNum: 2 }, { kind: 'gap', label: 'Armrest' }, { kind: 'seat', seatNum: 3 }] }
    ];
  }
  // Toyota Sienna (5 passengers + driver = 6)
  if (totalSeats === 5) {
    return [
      { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] },
      { label: 'Middle Row', cols: 3, cells: [{ kind: 'seat', seatNum: 2 }, { kind: 'gap', label: 'Aisle' }, { kind: 'seat', seatNum: 3 }] },
      { label: 'Rear Row', cols: 3, cells: [{ kind: 'seat', seatNum: 4 }, { kind: 'gap', label: 'Aisle' }, { kind: 'seat', seatNum: 5 }] }
    ];
  }
  // 7-Seater Metro Shuttle (Jos-Bukuru): 7 passengers + driver = 8
  if (totalSeats === 7) {
    return [
      { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] },
      { label: 'Middle Row', cols: 3, cells: [{ kind: 'seat', seatNum: 2 }, { kind: 'seat', seatNum: 3 }, { kind: 'seat', seatNum: 4 }] },
      { label: 'Rear Row', cols: 3, cells: [{ kind: 'seat', seatNum: 5 }, { kind: 'seat', seatNum: 6 }, { kind: 'seat', seatNum: 7 }] }
    ];
  }
  // 12-Seater Bus (12 passengers + driver = 13)
  if (totalSeats === 12) {
    return [
      { label: 'Front Row', cols: 3, cells: [{ kind: 'driver' }, { kind: 'seat', seatNum: 1 }, { kind: 'seat', seatNum: 2 }] },
      { label: 'Row 2', cols: 3, cells: [{ kind: 'seat', seatNum: 3 }, { kind: 'seat', seatNum: 4 }, { kind: 'seat', seatNum: 5 }] },
      { label: 'Row 3', cols: 3, cells: [{ kind: 'seat', seatNum: 6 }, { kind: 'seat', seatNum: 7 }, { kind: 'seat', seatNum: 8 }] },
      {
        label: 'Rear Bench',
        cols: 4,
        cells: [
          { kind: 'seat', seatNum: 9 },
          { kind: 'seat', seatNum: 10 },
          { kind: 'seat', seatNum: 11 },
          { kind: 'seat', seatNum: 12 }
        ]
      }
    ];
  }
  // Shuttle Bus 14-Seater (14 passengers + driver): front pair, then 4 rows of 3
  if (totalSeats === 14) {
    const rows14: CabinRow[] = [
      { label: 'Front Row', cols: 3, cells: [{ kind: 'driver' }, { kind: 'seat', seatNum: 1 }, { kind: 'seat', seatNum: 2 }] }
    ];
    for (let r = 0; r < 4; r += 1) {
      const first = 3 + r * 3;
      rows14.push({
        label: r === 3 ? 'Rear Row' : `Row ${r + 2}`,
        cols: 3,
        cells: [{ kind: 'seat', seatNum: first }, { kind: 'seat', seatNum: first + 1 }, { kind: 'seat', seatNum: first + 2 }]
      });
    }
    return rows14;
  }
  // VIP Coaster 24-Seater (24 passengers + driver): 2 + aisle + 2 across 6 rows
  if (totalSeats === 24) {
    const rows24: CabinRow[] = [
      { label: 'Cockpit', cols: 5, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'gap', label: 'Aisle' }, { kind: 'gap', label: 'Door' }, { kind: 'gap', label: 'Door' }] }
    ];
    for (let r = 0; r < 6; r += 1) {
      const first = 1 + r * 4;
      rows24.push({
        label: r === 5 ? 'Rear Row' : `Row ${r + 1}`,
        cols: 5,
        cells: [
          { kind: 'seat', seatNum: first },
          { kind: 'seat', seatNum: first + 1 },
          { kind: 'gap', label: 'Aisle' },
          { kind: 'seat', seatNum: first + 2 },
          { kind: 'seat', seatNum: first + 3 }
        ]
      });
    }
    return rows24;
  }
  // Fallback for any other custom vehicle capacity (e.g. G-Wagon SUV 4 + driver)
  const rows: CabinRow[] = [
    { label: 'Front Cabin', cols: 3, cells: [{ kind: 'driver' }, { kind: 'gap', label: 'Console' }, { kind: 'seat', seatNum: 1 }] }
  ];
  let rowIdx = 2;
  for (let s = 2; s <= totalSeats; s += 3) {
    const cells: CabinCell[] = [];
    for (let k = s; k < s + 3 && k <= totalSeats; k += 1) {
      cells.push({ kind: 'seat', seatNum: k });
    }
    rows.push({ label: `Row ${rowIdx}`, cols: 3, cells });
    rowIdx += 1;
  }
  return rows;
}

function isShuttleTripId(id: string): boolean {
  return id.startsWith('trip-jos-bukuru-shuttle-');
}

function formatDepartureClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' });
}

const PAYMENT_OPTIONS: { id: string; title: string; desc: string; tag?: string }[] = [
  { id: 'paystack_card', title: 'Paystack card', desc: 'Verve, Mastercard or Visa. Your QR boarding pass activates once payment confirms.', tag: 'Instant' },
  { id: 'paystack_transfer', title: 'Paystack bank transfer', desc: 'Transfer to a one-time account number; payment is matched automatically.' },
  { id: 'paystack_ussd', title: 'Paystack USSD', desc: 'Dial your bank code (*737#, *901#, *894#) to pay from any phone.' },
  { id: 'direct_bank_transfer', title: 'Direct bank transfer', desc: 'Transfer to Novara Global Group Ltd; confirmed manually once we receive it.' },
  { id: 'wallet', title: 'Novara Wallet', desc: 'Pay from your Novara wallet balance.' },
  { id: 'pay_at_terminal', title: 'Pay at terminal', desc: 'Reserve now and pay cash or POS at the park. Seats are held for 2 hours.' }
];

function getTimeBucket(iso: string): 'morning' | 'afternoon' | 'evening' {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'morning';
  const watHour = (d.getUTCHours() + 1) % 24;
  if (watHour < 12) return 'morning';
  if (watHour < 17) return 'afternoon';
  return 'evening';
}

function getVehicleAmenities(trip: IntercityTrip): string[] {
  return getClassAmenities(trip.vehicle_type, Number(trip.fare_ngn));
}

function getTripDurationLabel(trip: IntercityTrip): string {
  return getRouteDuration(trip);
}

export const IntercityPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFrom = searchParams.get('from');
  const initialVehicle = searchParams.get('vehicle') || 'all';
  const initialPax = Math.max(1, Math.min(12, Number(searchParams.get('pax') || 1) || 1));
  const isReturnMode = searchParams.get('mode') === 'return';
  const returnDateParam = searchParams.get('returnDate') || '';
  const [requestedSeats, setRequestedSeats] = useState<number>(initialPax);
  const [timeFilter, setTimeFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [selectedReturnTripId, setSelectedReturnTripId] = useState<string>('');
  const [bankTransferRef, setBankTransferRef] = useState('');
  const [routeFilter, setRouteFilter] = useState<string>(initialFrom || 'all');
  const [toCityFilter, setToCityFilter] = useState<string>(searchParams.get('to') || 'all');
  const [originTerminalFilter, setOriginTerminalFilter] = useState<string>(searchParams.get('originTerminal') || '');
  const [destTerminalFilter, setDestTerminalFilter] = useState<string>(searchParams.get('destTerminal') || '');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFilterKey>(
    VEHICLE_CLASSES.some((v) => v.key === initialVehicle) ? (initialVehicle as VehicleFilterKey) : 'all'
  );
  const [trips, setTrips] = useState<IntercityTrip[]>([]);
  const [tripsLoaded, setTripsLoaded] = useState(false);
  const [bookings, setBookings] = useState<TicketBooking[]>([]);
  const [selectedTripId, setSelectedTripId] = useState<string>('');
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [coPassengerNames, setCoPassengerNames] = useState<Record<number, string>>({});
  const [holdSeconds, setHoldSeconds] = useState(600);
  const [passengerName, setPassengerName] = useState('');
  const [passengerPhone, setPassengerPhone] = useState('');
  const [passengerEmail, setPassengerEmail] = useState('');
  const [passengerGender, setPassengerGender] = useState('Female');
  const [nextOfKinName, setNextOfKinName] = useState('');
  const [nextOfKinPhone, setNextOfKinPhone] = useState('');
  const [travelInsurance, setTravelInsurance] = useState(false);
  const [extraLuggage, setExtraLuggage] = useState(false);
  const [promoCode, setPromoCode] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('paystack_card');
  const [includeLocalPickup, setIncludeLocalPickup] = useState(searchParams.get('pickup') === '1');
  const [showExtras, setShowExtras] = useState(searchParams.get('pickup') === '1');
  const [pickupPostalCode, setPickupPostalCode] = useState(searchParams.get('pickupPostal') || '');
  const [pickupAddress, setPickupAddress] = useState(searchParams.get('pickupAddr') || '');
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number }>({ lat: 9.8524, lng: 8.9022 });
  const [locatingGps, setLocatingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingPaystack, setVerifyingPaystack] = useState(false);
  const [confirmedTickets, setConfirmedTickets] = useState<TicketBooking[]>([]);
  const [activeTicketIdx, setActiveTicketIdx] = useState(0);
  const [pendingPaystack, setPendingPaystack] = useState<{
    reference: string;
    authorizationUrl: string;
    mode: 'live' | 'sandbox';
    amountNgn: number;
    email: string;
    seatNumbers: number[];
    ticketCodes: string[];
    itineraryId: string;
    bookings: TicketBooking[];
    pickupRef?: string;
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Search scope: within-state (city shuttles, park pickups, airport rides) or interstate corridors,
  // narrowed by origin city, destination city and exact pickup / drop-off terminals.
  const scopeTrips = (
    all: IntercityTrip[],
    f: { from: string; to: string; originTerminal: string; destTerminal: string }
  ): { scoped: IntercityTrip[]; exactStops: boolean; withinScope: boolean; base: IntercityTrip[] } => {
    const tripParamId = searchParams.get('trip') || '';
    const tripParamTrip = all.find((t) => t.id === tripParamId);
    const withinScope =
      searchParams.get('scope') === 'within' || isShuttleTripId(tripParamId) || (tripParamTrip ? isWithinStateTrip(tripParamTrip) : false);
    const originTerminal = f.originTerminal || (withinScope && tripParamTrip ? tripParamTrip.origin_terminal : '');
    const destTerminal = f.destTerminal || (withinScope && tripParamTrip ? tripParamTrip.destination_terminal : '');
    const base = all.filter((t) => (withinScope ? isWithinStateTrip(t) : !isWithinStateTrip(t)));
    const cityScoped = base.filter(
      (t) => (f.from === 'all' || t.origin_city === f.from) && (withinScope || f.to === 'all' || t.destination_city === f.to)
    );
    const exact = cityScoped.filter(
      (t) => (!originTerminal || t.origin_terminal === originTerminal) && (!destTerminal || t.destination_terminal === destTerminal)
    );
    if (exact.length > 0) return { scoped: exact, exactStops: true, withinScope, base };
    // Interstate: same city pair but a different terminal still gets you there
    return { scoped: cityScoped, exactStops: !originTerminal && !destTerminal, withinScope, base };
  };

  const computeAvailableSeats = (trip: IntercityTrip): number[] => {
    if (Array.isArray(trip.available_seat_numbers)) {
      return trip.available_seat_numbers;
    }
    const total = Number(trip.total_seats || 5);
    const booked = new Set(trip.booked_seats || []);
    return Array.from({ length: total }, (_, i) => i + 1).filter((n) => !booked.has(n));
  };

  const load = async (preferredTripId?: string) => {
    try {
      const t = await api<{ trips: IntercityTrip[] }>('/api/mobility/intercity/trips');
      setTrips(t.trips);
      setTripsLoaded(true);
      if (t.trips.length > 0) {
        const tripParam = searchParams.get('trip');
        const fromParam = searchParams.get('from');
        const vehicleParam = searchParams.get('vehicle');
        const pickupParam = searchParams.get('pickup');
        const pickupPostalParam = searchParams.get('pickupPostal');
        const pickupAddrParam = searchParams.get('pickupAddr');
        if (pickupParam === '1') {
          setIncludeLocalPickup(true);
        }
        if (pickupPostalParam) {
          setPickupPostalCode(pickupPostalParam);
        }
        if (pickupAddrParam) {
          setPickupAddress(pickupAddrParam);
        }
        const scope = scopeTrips(t.trips, {
          from: fromParam || routeFilter,
          to: toCityFilter,
          originTerminal: originTerminalFilter,
          destTerminal: destTerminalFilter
        });
        const pool = scope.scoped.length > 0 ? scope.scoped : scope.base.length > 0 ? scope.base : t.trips;
        const paxParam = Math.max(1, Math.min(12, Number(searchParams.get('pax') || 1)));
        const targetId = preferredTripId || tripParam || selectedTripId;
        const activeFrom = fromParam || (routeFilter !== 'all' ? routeFilter : null);
        const activeVehicle = vehicleParam || vehicleFilter;
        const activeTrip =
          pool.find((tr) => tr.id === targetId) ||
          (activeVehicle && activeVehicle !== 'all'
            ? pool.find(
                (tr) =>
                  matchVehicleKey(tr.vehicle_type, activeVehicle) &&
                  (!activeFrom || tr.origin_city.toLowerCase() === activeFrom.toLowerCase()) &&
                  computeAvailableSeats(tr).length > 0
              ) ||
              pool.find(
                (tr) =>
                  matchVehicleKey(tr.vehicle_type, activeVehicle) &&
                  (!activeFrom || tr.origin_city.toLowerCase() === activeFrom.toLowerCase())
              ) ||
              pool.find((tr) => matchVehicleKey(tr.vehicle_type, activeVehicle))
            : undefined) ||
          (activeFrom ? pool.find((tr) => tr.origin_city.toLowerCase() === activeFrom.toLowerCase() && computeAvailableSeats(tr).length > 0) : undefined) ||
          pool.find((tr) => computeAvailableSeats(tr).length > 0) ||
          pool[0];
        setSelectedTripId(activeTrip.id);
        const originCityKey: 'Jos' | 'Abuja' = activeTrip.origin_city === 'Abuja' ? 'Abuja' : 'Jos';
        const resolvedPostal = pickupPostalParam ? resolvePostalCode(pickupPostalParam, originCityKey) : null;
        const cityAreas = POSTAL_AREAS.filter((a) => a.city === originCityKey);
        const matchedArea =
          resolvedPostal ||
          (pickupAddrParam
            ? cityAreas.find((a) => pickupAddrParam.toLowerCase().includes(a.label.split(',')[0].toLowerCase().split('/')[0].trim()))
            : undefined);
        const initArea = matchedArea || cityAreas[0];
        if (initArea) {
          setPickupCoords({ lat: initArea.lat, lng: initArea.lng });
        }
        const openSeats = computeAvailableSeats(activeTrip);
        setSelectedSeats((prev) => {
          const valid = prev.filter((s) => openSeats.includes(s));
          if (valid.length > 0) return valid;
          return openSeats.slice(0, Math.min(paxParam, openSeats.length));
        });
      }
      const b = await api<{ bookings: TicketBooking[] }>('/api/mobility/intercity/my-bookings');
      setBookings(b.bookings);
    } catch {
      // ignore if unauthenticated for my-bookings
    }
  };

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('reference') || params.get('trxref');
    if (ref) {
      setVerifyingPaystack(true);
      api<{ verified: boolean; booking: TicketBooking; bookings?: TicketBooking[] }>('/api/mobility/intercity/verify-payment', {
        method: 'POST',
        body: JSON.stringify({ reference: ref })
      })
        .then((res) => {
          const list = res.bookings && res.bookings.length > 0 ? res.bookings : [res.booking];
          setConfirmedTickets(list);
          setActiveTicketIdx(0);
          setMsg(
            `Paystack payment confirmed for ${list.length} ${list.length === 1 ? 'seat' : 'seats'}! ` +
              list.map((b) => `Seat #${b.seat_number} (${b.ticket_code})`).join(', ')
          );
          window.history.replaceState({}, document.title, window.location.pathname);
          load();
        })
        .catch((e) => setErr((e as Error).message))
        .finally(() => setVerifyingPaystack(false));
    }
  }, []);

  // 10-minute seat hold countdown timer (Design Concept Page 6)
  useEffect(() => {
    if (selectedSeats.length === 0) return;
    setHoldSeconds(600);
    const timer = window.setInterval(() => {
      setHoldSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedSeats.join(','), selectedTripId]);

  const holdClock = `${String(Math.floor(holdSeconds / 60)).padStart(2, '0')}:${String(holdSeconds % 60).padStart(2, '0')}`;

  const selectTrip = (trip: IntercityTrip, syncUrl = true) => {
    setSelectedTripId(trip.id);
    const openSeats = computeAvailableSeats(trip);
    const targetCount = Math.min(requestedSeats, openSeats.length);
    setSelectedSeats(openSeats.slice(0, targetCount));
    setCoPassengerNames({});
    setConfirmedTickets([]);
    setPendingPaystack(null);
    const cityKey: 'Jos' | 'Abuja' = trip.origin_city === 'Abuja' ? 'Abuja' : 'Jos';
    const resolvedPostal = pickupPostalCode ? resolvePostalCode(pickupPostalCode, cityKey) : null;
    const defaultArea = resolvedPostal || POSTAL_AREAS.find((a) => a.city === cityKey) || POSTAL_AREAS[0];
    setPickupCoords({ lat: defaultArea.lat, lng: defaultArea.lng });

    if (syncUrl && !isWithinStateTrip(trip)) {
      const nextVehicle = vehicleKeyFromType(trip.vehicle_type);
      setVehicleFilter(nextVehicle);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('from', cityKey);
      if (nextVehicle !== 'all') nextParams.set('vehicle', nextVehicle);
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleFilterChange = (
    nextRoute: string,
    nextVehicle: VehicleFilterKey,
    stops: { to?: string; originTerminal?: string; destTerminal?: string } = {}
  ) => {
    const nextTo = stops.to ?? toCityFilter;
    const nextOriginTerminal = stops.originTerminal ?? originTerminalFilter;
    const nextDestTerminal = stops.destTerminal ?? destTerminalFilter;
    setRouteFilter(nextRoute);
    setVehicleFilter(nextVehicle);
    setToCityFilter(nextTo);
    setOriginTerminalFilter(nextOriginTerminal);
    setDestTerminalFilter(nextDestTerminal);
    const nextParams = new URLSearchParams(searchParams);
    const setOrDelete = (key: string, value: string, empty: string) => {
      if (!value || value === empty) nextParams.delete(key);
      else nextParams.set(key, value);
    };
    setOrDelete('from', nextRoute, 'all');
    setOrDelete('to', nextTo, 'all');
    setOrDelete('vehicle', nextVehicle, 'all');
    setOrDelete('originTerminal', nextOriginTerminal, '');
    setOrDelete('destTerminal', nextDestTerminal, '');
    if (stops.originTerminal !== undefined || stops.destTerminal !== undefined) nextParams.delete('trip');
    setSearchParams(nextParams, { replace: true });

    const candidates = scopeTrips(trips, {
      from: nextRoute,
      to: nextTo,
      originTerminal: nextOriginTerminal,
      destTerminal: nextDestTerminal
    }).scoped.filter((t) => matchVehicleKey(t.vehicle_type, nextVehicle));
    if (candidates.length > 0) {
      selectTrip(candidates[0], false);
    }
  };

  const toggleSeat = (seatNum: number) => {
    setSelectedSeats((prev) => {
      if (effectiveRequestedSeats <= 1) {
        return [seatNum];
      }
      if (prev.includes(seatNum)) {
        return prev.filter((s) => s !== seatNum);
      }
      if (prev.length < effectiveRequestedSeats) {
        return [...prev, seatNum].sort((a, b) => a - b);
      }
      return [...prev.slice(1), seatNum].sort((a, b) => a - b);
    });
  };

  const handleSeatCountChange = (nextCount: number) => {
    const maxSeats = Math.max(1, activeAvailableSeats.length);
    const clamped = Math.max(1, Math.min(nextCount, maxSeats));
    setRequestedSeats(clamped);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('pax', String(clamped));
    setSearchParams(nextParams, { replace: true });
    setSelectedSeats((prev) => {
      if (prev.length > clamped) return prev.slice(0, clamped);
      if (prev.length === 0 && activeAvailableSeats.length > 0) return [activeAvailableSeats[0]];
      return prev;
    });
  };

  const tripScope = scopeTrips(trips, {
    from: routeFilter,
    to: toCityFilter,
    originTerminal: originTerminalFilter,
    destTerminal: destTerminalFilter
  });
  const isShuttleOnly = tripScope.withinScope;
  const baseScopedTrips = tripScope.base;
  // Keep all vehicles on the chosen route visible so users can easily switch to an alternative car
  const routeScopedTrips = tripScope.scoped;
  const scopeCity = routeFilter !== 'all' ? routeFilter : routeScopedTrips[0]?.origin_city || 'Jos';
  const withinStops = TERMINALS.filter((tm) => tm.city === scopeCity);
  const interstateOrigins = Array.from(new Set(baseScopedTrips.map((t) => t.origin_city)));
  const interstateDestinations = Array.from(
    new Set(baseScopedTrips.filter((t) => routeFilter === 'all' || t.origin_city === routeFilter).map((t) => t.destination_city))
  );
  const vehicleOptions = VEHICLE_CLASSES.filter((v) => routeScopedTrips.some((t) => vehicleKeyFromType(t.vehicle_type) === v.key));
  const routeHeading = isShuttleOnly
    ? routeScopedTrips.length > 0 && tripScope.exactStops && (originTerminalFilter || destTerminalFilter || searchParams.get('trip'))
      ? `${terminalLabel(routeScopedTrips[0].origin_terminal)} → ${terminalLabel(routeScopedTrips[0].destination_terminal)}`
      : `${scopeCity} City Shuttles, Park Pickups & Airport Rides`
    : routeFilter !== 'all' && toCityFilter !== 'all'
      ? `${routeFilter} → ${toCityFilter} Departures`
      : routeFilter !== 'all'
        ? `Departures from ${routeFilter}`
        : 'Inter-City Departures';
  const timeScopedTrips = routeScopedTrips.filter((t) => timeFilter === 'all' || getTimeBucket(t.departure_time) === timeFilter);
  const noExactMatch =
    tripsLoaded && trips.length > 0 && (routeScopedTrips.length === 0 || (timeFilter !== 'all' && timeScopedTrips.length === 0));
  const unsortedDisplayTrips =
    timeScopedTrips.length > 0 ? timeScopedTrips : routeScopedTrips.length > 0 ? routeScopedTrips : baseScopedTrips;
  const activeTrip =
    unsortedDisplayTrips.find((t) => t.id === selectedTripId) ||
    unsortedDisplayTrips.find((t) => matchVehicleKey(t.vehicle_type, vehicleFilter)) ||
    unsortedDisplayTrips[0] ||
    null;
  const displayTrips = activeTrip
    ? [activeTrip, ...unsortedDisplayTrips.filter((t) => t.id !== activeTrip.id)]
    : unsortedDisplayTrips;
  // Departure list keeps a stable time-of-day order so picking a card never reshuffles it
  const watMinutes = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? 0 : ((d.getUTCHours() + 1) % 24) * 60 + d.getUTCMinutes();
  };
  const listTrips = [...unsortedDisplayTrips].sort((a, b) => watMinutes(a.departure_time) - watMinutes(b.departure_time));
  const activeTripId = activeTrip?.id;
  useEffect(() => {
    // Keep the chosen departure visible inside the scrollable list without moving the page
    const list = document.querySelector<HTMLElement>('.nv-dep-list');
    const card = list?.querySelector<HTMLElement>('.nv-dep-card.is-selected');
    if (!list || !card || list.scrollHeight <= list.clientHeight) return;
    const top = card.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + card.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top: Math.max(0, top - 8), behavior: 'smooth' });
    }
  }, [activeTripId]);
  const returnLegOptions =
    isReturnMode && activeTrip && !isShuttleOnly
      ? trips.filter(
          (t) => !isWithinStateTrip(t) && t.origin_city === activeTrip.destination_city && t.destination_city === activeTrip.origin_city
        )
      : [];
  const activeReturnTrip =
    returnLegOptions.find((t) => t.id === selectedReturnTripId) || returnLegOptions[0] || null;
  const activeBookedSet = new Set<number>(activeTrip?.booked_seats || []);
  const activeFemaleSet = new Set<number>(activeTrip?.female_seats || []);
  const activeAvailableSeats = activeTrip ? computeAvailableSeats(activeTrip) : [];
  const activeTotalSeats = Number(activeTrip?.total_seats || 5);
  const maxSelectableSeats = Math.max(1, activeAvailableSeats.length);
  const effectiveRequestedSeats = Math.min(requestedSeats, maxSelectableSeats);
  const cabinRows = buildCabinRows(activeTotalSeats);

  // City Ride pickup auto-calculation (₦100/km from Novara Jos Park Old Airport or Abuja Utako Terminal)
  const originCityKey: 'Jos' | 'Abuja' = activeTrip?.origin_city === 'Abuja' ? 'Abuja' : 'Jos';
  const originTerminalLat = TERMINAL_COORDS[originCityKey].lat;
  const originTerminalLng = TERMINAL_COORDS[originCityKey].lng;
  const mappedPickupPostal = includeLocalPickup
    ? matchStreetToPostal(pickupAddress, originCityKey) || resolvePostalCode(pickupPostalCode, originCityKey)
    : null;
  const checkoutSuggestions = includeLocalPickup ? suggestAreas(pickupAddress, originCityKey) : [];
  const effectivePickupLat = mappedPickupPostal ? mappedPickupPostal.lat : pickupCoords.lat;
  const effectivePickupLng = mappedPickupPostal ? mappedPickupPostal.lng : pickupCoords.lng;
  const pickupDistanceKm = includeLocalPickup
    ? calcRoadKm(effectivePickupLat, effectivePickupLng, originTerminalLat, originTerminalLng)
    : 0;
  const pickupFeeNgn = includeLocalPickup ? Math.round(pickupDistanceKm * DOORSTEP_RATE_PER_KM) : 0;

  const useMyGpsForPickup = () => {
    if (!navigator.geolocation) {
      setErr('GPS is not supported on this browser. Please choose an area below.');
      return;
    }
    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        setPickupCoords({ lat, lng });
        if (!pickupAddress.trim()) {
          setPickupAddress(`My GPS Location (${lat}, ${lng})`);
        }
        setLocatingGps(false);
      },
      () => {
        setErr('Could not access GPS location. Please select your pickup area from the list.');
        setLocatingGps(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Live multi-seat fare calculation with doorstep pickup (₦100/km), 5% group discount (5+ seats), add-ons & promo code
  const seatCount = selectedSeats.length;
  const unitFare = Number(activeTrip?.fare_ngn || 0);
  const baseSubtotal = unitFare * seatCount;
  const groupDiscountNgn = seatCount >= 5 ? Math.round(baseSubtotal * 0.05) : 0;
  const insuranceFee = travelInsurance ? 500 * seatCount : 0;
  const luggageFee = extraLuggage ? 1500 * seatCount : 0;
  const promoUpper = promoCode.trim().toUpperCase();
  const promoDiscountNgn =
    promoUpper === 'GOSA10' || promoUpper === 'NOVARA10'
      ? Math.min(3000 * seatCount, Math.round(baseSubtotal * 0.1))
      : 0;
  const totalDueNgn = Math.max(0, baseSubtotal + pickupFeeNgn + insuranceFee + luggageFee - groupDiscountNgn - promoDiscountNgn);

  const bookTrip = async () => {
    if (!activeTrip) return;
    if (selectedSeats.length === 0) {
      setErr('Please tap an available seat in the cabin before checking out.');
      return;
    }
    if (selectedSeats.length < effectiveRequestedSeats) {
      const remaining = effectiveRequestedSeats - selectedSeats.length;
      setErr(`Please pick ${remaining} more ${remaining === 1 ? 'seat' : 'seats'} in the cabin (or lower your seat count).`);
      return;
    }
    if (!passengerName.trim() || passengerName.trim().length < 2) {
      setErr('Please enter the lead passenger full name.');
      return;
    }
    if (!passengerPhone.trim() || passengerPhone.trim().length < 7) {
      setErr('Please enter a valid WhatsApp/phone number for your tickets.');
      return;
    }
    if (includeLocalPickup && !mappedPickupPostal && pickupAddress.trim().length < 3) {
      setErr('Please enter your 6-digit postal code or pickup address (or tap Use GPS).');
      return;
    }
    setErr('');
    setMsg('');
    setSubmitting(true);
    try {
      const passengersPayload = selectedSeats.map((seatNum, idx) => ({
        name:
          idx === 0
            ? passengerName.trim()
            : (coPassengerNames[seatNum] || '').trim() || `${passengerName.trim()} (Guest ${idx + 1})`,
        gender: passengerGender
      }));

      const res = await api<{
        itineraryId: string;
        booking: TicketBooking;
        bookings?: TicketBooking[];
        pickupRide: { reference_code: string } | null;
        paystack: {
          authorizationUrl: string;
          reference: string;
          mode: 'live' | 'sandbox';
          amountNgn: number;
          email: string;
        };
      }>('/api/mobility/intercity/book', {
        method: 'POST',
        body: JSON.stringify({
          tripId: activeTrip.id,
          passengerName: passengerName.trim(),
          passengerPhone: passengerPhone.trim(),
          passengerEmail: passengerEmail.trim() || undefined,
          passengerGender,
          nextOfKinName: nextOfKinName.trim() || undefined,
          nextOfKinPhone: nextOfKinPhone.trim() || undefined,
          travelInsurance,
          extraLuggage,
          promoCode: promoUpper || undefined,
          seatNumbers: selectedSeats,
          passengers: passengersPayload,
          paymentMethod,
          callbackUrl: `${window.location.origin}/intercity`,
          includePickupRide: includeLocalPickup
            ? {
                pickupAddress:
                  pickupAddress.trim() ||
                  (mappedPickupPostal ? `${mappedPickupPostal.label} (${mappedPickupPostal.postalCode})` : 'City Ride Pickup'),
                postalCode: mappedPickupPostal?.postalCode || pickupPostalCode.trim() || undefined,
                pickupLat: effectivePickupLat,
                pickupLng: effectivePickupLng
              }
            : undefined
        })
      });

      const createdList = res.bookings && res.bookings.length > 0 ? res.bookings : [res.booking];

      if (paymentMethod === 'pay_at_terminal') {
        setConfirmedTickets(createdList);
        setActiveTicketIdx(0);
        setMsg(
          `${createdList.length} ${createdList.length === 1 ? 'seat' : 'seats'} reserved for 2 hours! ` +
            `Refs: ${createdList.map((b) => b.ticket_code).join(', ')}`
        );
        await load(activeTrip.id);
        return;
      }

      if (res.paystack.mode === 'live' && res.paystack.authorizationUrl) {
        window.location.href = res.paystack.authorizationUrl;
        return;
      }

      setPendingPaystack({
        reference: res.paystack.reference,
        authorizationUrl: res.paystack.authorizationUrl,
        mode: res.paystack.mode,
        amountNgn: res.paystack.amountNgn,
        email: res.paystack.email,
        seatNumbers: createdList.map((b) => b.seat_number),
        ticketCodes: createdList.map((b) => b.ticket_code),
        itineraryId: res.itineraryId,
        bookings: createdList,
        pickupRef: res.pickupRide?.reference_code
      });
      await load(activeTrip.id);
    } catch (e) {
      setErr((e as Error).message);
      await load(activeTrip.id);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmSandboxPaystack = async () => {
    if (!pendingPaystack) return;
    setErr('');
    setVerifyingPaystack(true);
    try {
      const verified = await api<{ verified: boolean; booking: TicketBooking; bookings?: TicketBooking[] }>(
        '/api/mobility/intercity/verify-payment',
        {
          method: 'POST',
          body: JSON.stringify({ reference: pendingPaystack.reference })
        }
      );
      const list = verified.bookings && verified.bookings.length > 0 ? verified.bookings : pendingPaystack.bookings;
      setConfirmedTickets(list);
      setActiveTicketIdx(0);
      setMsg(
        `Paystack payment confirmed for ${list.length} ${list.length === 1 ? 'seat' : 'seats'}! ` +
          list.map((b) => `Seat #${b.seat_number} (${b.ticket_code})`).join(', ') +
          (pendingPaystack.pickupRef ? ` · Doorstep pickup ${pendingPaystack.pickupRef} dispatched.` : '')
      );
      setPendingPaystack(null);
      await load(activeTrip?.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setVerifyingPaystack(false);
    }
  };

  const renderCabinSeatButton = (seatNum: number) => {
    const isBooked = activeBookedSet.has(seatNum);
    const isSelected = !isBooked && selectedSeats.includes(seatNum);
    const isNextToWoman = !isBooked && (activeFemaleSet.has(seatNum - 1) || activeFemaleSet.has(seatNum + 1));
    const pos = getSeatPositionLabel(seatNum, activeTotalSeats);

    return (
      <button
        key={seatNum}
        type="button"
        disabled={isBooked}
        onClick={() => toggleSeat(seatNum)}
        aria-label={`Seat ${seatNum}, ${pos.short}, ${isBooked ? 'Taken' : isSelected ? 'Selected' : 'Available'}`}
        style={{
          padding: '0.62rem 0.35rem',
          borderRadius: 12,
          border: isSelected
            ? '2px solid #D98A12'
            : isBooked
              ? '1.5px solid #CBD5E1'
              : isNextToWoman
                ? '1.5px solid #EC4899'
                : '1.5px solid #94A3B8',
          background: isSelected ? '#D97706' : isBooked ? '#E2E8F0' : '#FFFFFF',
          color: isSelected ? '#1C1917' : isBooked ? '#94A3B8' : '#292524',
          cursor: isBooked ? 'not-allowed' : 'pointer',
          display: 'grid',
          gap: 2,
          justifyItems: 'center',
          boxShadow: isSelected ? '0 6px 14px rgba(244, 166, 42, 0.34)' : 'none',
          transition: 'all 0.14s ease'
        }}
      >
        <span style={{ fontWeight: 800, fontSize: '0.84rem' }}>Seat {seatNum}</span>
        <span
          style={{
            fontSize: '0.66rem',
            fontWeight: 700,
            color: isSelected ? '#1C1917' : isBooked ? '#94A3B8' : isNextToWoman ? '#BE185D' : '#B45309'
          }}
        >
          {isBooked ? 'Taken' : isSelected ? 'Selected ✓' : pos.short}
        </span>
      </button>
    );
  };

  return (
    <div style={{ display: 'grid', gap: '1.15rem' }}>
      {/* Step header band */}
      <div className="nv-step-band nv-reveal-in">
        <div style={{ display: 'grid', gap: 4, minWidth: 0 }}>
          <span className="nv-step-eyebrow">
            {passengerName.trim() || passengerPhone.trim() ? 'Step 2 of 2 · Passenger details & payment' : 'Step 1 of 2 · Departure + live seat picker'}
          </span>
          <h1 className="nv-step-title">{routeHeading}</h1>
          <span className="nv-step-meta">
            {tripsLoaded ? (
              <>
                <strong>{displayTrips.length}</strong> {displayTrips.length === 1 ? 'departure' : 'departures'} ·{' '}
                <strong className="nv-step-highlight">
                  {effectiveRequestedSeats} {effectiveRequestedSeats === 1 ? 'seat' : 'seats'}
                </strong>
                {activeTrip && (
                  <>
                    {' '}· Selected: <strong>{formatDepartureClock(activeTrip.departure_time)}</strong> {getShortVehicleName(activeTrip.vehicle_type)}
                  </>
                )}
              </>
            ) : (
              'Loading departures…'
            )}
          </span>
        </div>
        <Link to="/" className="nv-step-modify">← Modify Search</Link>
      </div>

      {noExactMatch && (
        <div className="nv-step-notice nv-reveal-in" role="status">
          <span>
            No scheduled departures matched that exact search, so all available departures are shown below.
          </span>
          <Link to="/charter">Request Private Charter →</Link>
        </div>
      )}

      {tripsLoaded && displayTrips.length === 0 && (
        <div className="nv-card nv-reveal-in" style={{ textAlign: 'center', display: 'grid', gap: '0.6rem', justifyItems: 'center', padding: '2rem 1.25rem' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#1A1715' }}>No scheduled departures matched that search.</h3>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#6C635B', maxWidth: 460 }}>
            Try all times and vehicle classes, pick another route, or request a private vehicle charter.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="nv-btn nv-btn-outline"
              onClick={() => {
                setTimeFilter('all');
                handleFilterChange('all', 'all', { to: 'all', originTerminal: '', destTerminal: '' });
              }}
            >
              Reset filters
            </button>
            <Link to="/charter" className="nv-btn nv-btn-primary">Request Private Charter</Link>
          </div>
        </div>
      )}

      {/* Clean Departure Switcher */}
      <div className="nv-card nv-reveal-in" style={{ padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bus size={20} color="#D97706" />
            <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#1C1917' }}>
              {routeHeading}
            </h2>
          </div>
          <span className="nv-badge nv-badge-amber">No account required</span>
        </div>

        {!activeTrip && err && <div className="nv-banner nv-banner-error">{err}</div>}
        {!activeTrip && msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
          {[
            { id: 'all', label: 'All Times' },
            { id: 'morning', label: 'Morning' },
            { id: 'afternoon', label: 'Afternoon' },
            { id: 'evening', label: 'Evening' }
          ].map((tf) => (
            <button
              key={tf.id}
              type="button"
              onClick={() => setTimeFilter(tf.id as typeof timeFilter)}
              style={{
                padding: '0.36rem 0.78rem',
                borderRadius: 999,
                border: timeFilter === tf.id ? '1.5px solid #1C1917' : '1px solid rgba(28,25,23,0.16)',
                background: timeFilter === tf.id ? '#1C1917' : '#FFFFFF',
                color: timeFilter === tf.id ? '#FAF7F2' : '#1C1917',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer'
              }}
            >
              {tf.label}
            </button>
          ))}
          {(() => {
            const selectStyle: React.CSSProperties = { maxWidth: 230, minHeight: 38, height: 38, padding: '0.35rem 2.1rem 0.35rem 0.75rem', fontSize: '0.82rem' };
            const hasFilters =
              routeFilter !== 'all' || toCityFilter !== 'all' || vehicleFilter !== 'all' || timeFilter !== 'all' || !!originTerminalFilter || !!destTerminalFilter;
            return (
              <>
                {isShuttleOnly ? (
                  <>
                    <select
                      className="nv-select"
                      style={selectStyle}
                      aria-label="City"
                      value={scopeCity}
                      onChange={(e) => handleFilterChange(e.target.value, 'all', { originTerminal: '', destTerminal: '' })}
                    >
                      <option value="Jos">Jos (Plateau State)</option>
                      <option value="Abuja">Abuja (FCT)</option>
                    </select>
                    <select
                      className="nv-select"
                      style={selectStyle}
                      aria-label="Pick-up stop"
                      value={originTerminalFilter}
                      onChange={(e) => handleFilterChange(scopeCity, vehicleFilter, { originTerminal: e.target.value })}
                    >
                      <option value="">Any pick-up stop</option>
                      {withinStops.map((tm) => (
                        <option key={tm.name} value={tm.name}>From: {tm.short}</option>
                      ))}
                    </select>
                    <select
                      className="nv-select"
                      style={selectStyle}
                      aria-label="Drop-off stop"
                      value={destTerminalFilter}
                      onChange={(e) => handleFilterChange(scopeCity, vehicleFilter, { destTerminal: e.target.value })}
                    >
                      <option value="">Any drop-off stop</option>
                      {withinStops.map((tm) => (
                        <option key={tm.name} value={tm.name}>To: {tm.short}</option>
                      ))}
                    </select>
                  </>
                ) : (
                  <>
                    <select
                      className="nv-select"
                      style={selectStyle}
                      aria-label="Travelling from"
                      value={routeFilter}
                      onChange={(e) => handleFilterChange(e.target.value, vehicleFilter, { to: 'all', originTerminal: '', destTerminal: '' })}
                    >
                      <option value="all">From: any city</option>
                      {interstateOrigins.map((c) => (
                        <option key={c} value={c}>From: {c}</option>
                      ))}
                    </select>
                    <select
                      className="nv-select"
                      style={selectStyle}
                      aria-label="Destination"
                      value={toCityFilter}
                      onChange={(e) => handleFilterChange(routeFilter, vehicleFilter, { to: e.target.value, destTerminal: '' })}
                    >
                      <option value="all">To: any destination</option>
                      {interstateDestinations.map((c) => (
                        <option key={c} value={c}>To: {c}</option>
                      ))}
                    </select>
                  </>
                )}
                <select
                  className="nv-select"
                  style={selectStyle}
                  aria-label="Vehicle class"
                  value={vehicleFilter}
                  onChange={(e) => handleFilterChange(routeFilter, e.target.value as VehicleFilterKey)}
                >
                  <option value="all">All vehicles</option>
                  {vehicleOptions.map((v) => (
                    <option key={v.key} value={v.key}>
                      {v.name} ({v.seats} seats)
                    </option>
                  ))}
                </select>
                {hasFilters && (
                  <button
                    type="button"
                    className="nv-btn nv-btn-outline"
                    style={{ minHeight: 36, padding: '0.3rem 0.78rem', fontSize: '0.76rem' }}
                    onClick={() => {
                      setTimeFilter('all');
                      handleFilterChange('all', 'all', { to: 'all', originTerminal: '', destTerminal: '' });
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </>
            );
          })()}
        </div>

        {!tripScope.exactStops && (originTerminalFilter || destTerminalFilter) && (
          <div className="nv-banner nv-banner-warn" style={{ marginBottom: '0.75rem' }}>
            No direct departures between those exact stops — showing all {routeScopedTrips.length} departures on this {isShuttleOnly ? 'city network' : 'corridor'}.
          </div>
        )}

      </div>

      {/* Confirmed E-Tickets + Driver Card (supports single or multi-seat group bookings) */}
      {confirmedTickets.length > 0 && (
        <div className="nv-reveal-in" style={{ display: 'grid', gap: '0.75rem' }}>
          {confirmedTickets.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#1C1917' }}>
                Group Tickets ({confirmedTickets.length}):
              </span>
              {confirmedTickets.map((tk, i) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => setActiveTicketIdx(i)}
                  className={`nv-btn ${activeTicketIdx === i ? 'nv-btn-primary' : 'nv-btn-outline'}`}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem' }}
                >
                  Seat #{tk.seat_number} · {tk.ticket_code}
                </button>
              ))}
            </div>
          )}
          <ETicketCard
            booking={confirmedTickets[activeTicketIdx] || confirmedTickets[0]}
            onAddReturn={() => {
              const first = confirmedTickets[0];
              const returnTrip = trips.find((tr) => tr.origin_city === first.destination_city);
              if (returnTrip) selectTrip(returnTrip);
            }}
          />
        </div>
      )}

      {/* Departure list + live cabin seat picker */}
      {activeTrip && (
        <div className="nv-book-grid">
          <section className="nv-card nv-dep-panel nv-reveal-in" aria-label="Pick departure time">
            <div className="nv-panel-head">
              <h2 className="nv-panel-title">1. Pick departure time</h2>
              <span className="nv-panel-meta">
                {displayTrips.length} {displayTrips.length === 1 ? 'departure' : 'departures'}
              </span>
            </div>
            <div key={listTrips.map((t) => t.id).join(',')} className="nv-dep-list" role="radiogroup" aria-label="Departures">
              {listTrips.map((t, idx) => {
                const openSeats = computeAvailableSeats(t);
                const isSelectedTrip = activeTrip.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelectedTrip}
                    onClick={() => selectTrip(t)}
                    className={`nv-dep-card nv-reveal-in${isSelectedTrip ? ' is-selected' : ''}`}
                    style={{ ['--nv-i' as string]: Math.min(idx, 5) } as React.CSSProperties}
                  >
                    <span className="nv-dep-radio" aria-hidden="true" />
                    <span className="nv-dep-body">
                      <span className="nv-dep-top">
                        <span className="nv-dep-time">{formatDepartureClock(t.departure_time)}</span>
                        <span className="nv-dep-tag">{getShortVehicleName(t.vehicle_type)}</span>
                        <span className={`nv-dep-open${openSeats.length === 0 ? ' is-full' : ''}`}>
                          {openSeats.length > 0 ? `${openSeats.length} ${openSeats.length === 1 ? 'seat' : 'seats'} open` : 'Full'}
                        </span>
                      </span>
                      <span className="nv-dep-line">
                        {isWithinStateTrip(t)
                          ? `${terminalLabel(t.origin_terminal)} → ${terminalLabel(t.destination_terminal)}`
                          : `${t.origin_city} → ${t.destination_city}`}{' '}
                        · {getTripDurationLabel(t)}
                        {t.vehicle_plate ? (
                          <>
                            {' '}· Plate <span className="nv-mono">{t.vehicle_plate}</span>
                          </>
                        ) : null}
                      </span>
                      <span className="nv-dep-amenities">
                        {getVehicleAmenities(t)
                          .slice(0, 4)
                          .map((a) => (
                            <span key={a}>{a}</span>
                          ))}
                      </span>
                    </span>
                    <span className="nv-dep-price">
                      <small>Per seat</small>
                      <strong>₦{Number(t.fare_ngn).toLocaleString()}</strong>
                    </span>
                  </button>
                );
              })}
            </div>
            {returnLegOptions.length > 0 && (
              <div
                style={{
                  marginTop: '0.95rem',
                  paddingTop: '0.85rem',
                  borderTop: '1px dashed rgba(28,25,23,0.14)',
                  display: 'grid',
                  gap: '0.5rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: '0.86rem', color: '#1C1917' }}>
                    Return Departure {returnDateParam ? `(${returnDateParam})` : ''} · {activeTrip?.destination_city} → {activeTrip?.origin_city}
                  </strong>
                  <span className="nv-badge nv-badge-amber">Round Trip Selected</span>
                </div>
                <select
                  className="nv-select"
                  value={activeReturnTrip?.id || ''}
                  onChange={(e) => setSelectedReturnTripId(e.target.value)}
                >
                  {returnLegOptions.map((rt) => (
                    <option key={rt.id} value={rt.id}>
                      {formatDepartureClock(rt.departure_time)} · {rt.vehicle_type} ({rt.total_seats}+1) · ₦{Number(rt.fare_ngn).toLocaleString()} / seat
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          <section
            key={activeTrip.id}
            className="nv-card nv-seat-panel nv-reveal-in"
            style={{ ['--nv-i' as string]: 1 } as React.CSSProperties}
            aria-label="Pick your seat"
          >
            <div className="nv-panel-head">
              <div style={{ minWidth: 0 }}>
                <span className="nv-panel-eyebrow">2. Interactive cabin seat picker</span>
                <h3 className="nv-panel-title">
                  {activeTrip.vehicle_type} ({formatDepartureClock(activeTrip.departure_time)})
                </h3>
                <div className="nv-panel-sub">
                  {activeTrip.origin_terminal} → {activeTrip.destination_terminal}
                </div>
              </div>
              <span className={`nv-picked-badge${seatCount >= effectiveRequestedSeats && seatCount > 0 ? ' is-done' : ''}`}>
                {seatCount} / {effectiveRequestedSeats} picked
              </span>
            </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                {activeAvailableSeats.length > 0 && (
                  <select
                    aria-label="Number of seats"
                    className="nv-select"
                    style={{ width: 'auto', minHeight: 32, height: 32, padding: '0.2rem 1.8rem 0.2rem 0.65rem', fontSize: '0.76rem', fontWeight: 700 }}
                    value={effectiveRequestedSeats}
                    onChange={(e) => handleSeatCountChange(Number(e.target.value))}
                  >
                    {Array.from({ length: maxSelectableSeats }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'seat' : 'seats'}
                      </option>
                    ))}
                  </select>
                )}
                {selectedSeats.length > 0 && (
                  <span className="nv-badge nv-badge-amber">
                    <Clock size={12} /> {selectedSeats.length} {selectedSeats.length === 1 ? 'seat' : 'seats'} held · {holdClock}
                  </span>
                )}
              </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.85rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#FFFFFF', border: '1.5px solid #94A3B8', display: 'inline-block' }} />
                Available
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#D97706', border: '1.5px solid #D98A12', display: 'inline-block' }} />
                Your seat
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#E2E8F0', border: '1.5px solid #CBD5E1', display: 'inline-block' }} />
                Taken
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 13, height: 13, borderRadius: 4, background: '#FFFFFF', border: '1.5px solid #EC4899', display: 'inline-block' }} />
                Next to a woman
              </span>
            </div>

            {/* Front Windshield Vehicle Cabin */}
            <div
              style={{
                maxWidth: 380,
                margin: '0 auto',
                background: '#FAF7F2',
                border: '2px solid #CBD5E1',
                borderRadius: '34px 34px 18px 18px',
                padding: '0.95rem 1rem 1.1rem',
                display: 'grid',
                gap: '0.7rem'
              }}
            >
              <div
                style={{
                  textAlign: 'center',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: '#6B6258',
                  borderBottom: '1.5px dashed #CBD5E1',
                  paddingBottom: '0.45rem'
                }}
              >
                FRONT WINDSHIELD · {activeTotalSeats} PASSENGERS + DRIVER ({activeTotalSeats + 1})
              </div>

              {cabinRows.map((row, rIdx) => (
                <div key={rIdx}>
                  <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#6B6258', marginBottom: 4 }}>{row.label}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: `repeat(${row.cols}, 1fr)`, gap: '0.5rem' }}>
                    {row.cells.map((cell, cIdx) => {
                      if (cell.kind === 'driver') {
                        return (
                          <div
                            key={`drv-${cIdx}`}
                            style={{
                              padding: '0.62rem 0.35rem',
                              borderRadius: 12,
                              background: '#1C1917',
                              color: '#94A3B8',
                              display: 'grid',
                              gap: 2,
                              justifyItems: 'center',
                              alignContent: 'center'
                            }}
                          >
                            <span style={{ fontWeight: 800, fontSize: '0.76rem', color: '#FFFFFF' }}>DRV</span>
                            <span style={{ fontSize: '0.64rem', color: '#D97706' }}>Driver</span>
                          </div>
                        );
                      }
                      if (cell.kind === 'gap') {
                        return (
                          <div
                            key={`gap-${cIdx}`}
                            style={{
                              borderRadius: 10,
                              border: '1px dashed #CBD5E1',
                              display: 'grid',
                              placeItems: 'center',
                              fontSize: '0.66rem',
                              color: '#94A3B8',
                              fontWeight: 600
                            }}
                          >
                            {cell.label}
                          </div>
                        );
                      }
                      return renderCabinSeatButton(cell.seatNum);
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="nv-seat-summary">
              <div>
                <span>
                  Selected:{' '}
                  <strong>{seatCount > 0 ? selectedSeats.map((s) => `#${s}`).join(', ') : 'tap an open seat'}</strong>
                </span>
                <strong className="nv-seat-summary-total">₦{baseSubtotal.toLocaleString()}</strong>
              </div>
              <button
                type="button"
                className="nv-btn nv-btn-primary"
                disabled={seatCount < effectiveRequestedSeats || seatCount === 0}
                onClick={() => {
                  document.getElementById('nv-checkout')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  window.setTimeout(() => document.getElementById('nv-passenger-name')?.focus({ preventScroll: true }), 450);
                }}
              >
                Continue to passenger details →
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Passenger details, payment method & trip itinerary */}
      {activeTrip && (
        <div id="nv-checkout" key={`co-${activeTrip.id}`} className="nv-checkout-grid">
          <div className="nv-checkout-main">
            {pendingPaystack ? (
              <div className="nv-card nv-reveal-in">
                <div
                  style={{
                    border: '2px solid #D97706',
                    borderRadius: 14,
                    background: '#FFFDF8',
                    padding: '1rem',
                    display: 'grid',
                    gap: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: '#1C1917', fontSize: '0.95rem' }}>Paystack Checkout Prompt</strong>
                    <span className="nv-badge nv-badge-amber">Sandbox Mode</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#292524', display: 'grid', gap: 4 }}>
                    <div>
                      Seats held ({pendingPaystack.seatNumbers.length}):{' '}
                      <strong>{pendingPaystack.seatNumbers.map((s) => `#${s}`).join(', ')}</strong>
                    </div>
                    <div>Tickets: <code>{pendingPaystack.ticketCodes.join(', ')}</code></div>
                    <div>Payer email: <strong>{pendingPaystack.email}</strong></div>
                    <div>Reference: <code>{pendingPaystack.reference}</code></div>
                    <div>Total due: <strong style={{ color: '#B45309' }}>₦{pendingPaystack.amountNgn.toLocaleString()}</strong></div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="nv-btn nv-btn-primary"
                      style={{ flex: 1, justifyContent: 'center' }}
                      disabled={verifyingPaystack}
                      onClick={confirmSandboxPaystack}
                    >
                      {verifyingPaystack ? 'Verifying with Paystack...' : `Confirm Paystack Payment · ₦${pendingPaystack.amountNgn.toLocaleString()}`}
                    </button>
                    <button type="button" className="nv-btn nv-btn-outline" onClick={() => setPendingPaystack(null)}>
                      Close
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <section className="nv-card nv-co-section nv-reveal-in">
                  <div className="nv-panel-head">
                    <h3 className="nv-panel-title">1. Lead passenger</h3>
                    <span className="nv-badge nv-badge-amber">No account required</span>
                  </div>
                  <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                    <div>
                      <label className="nv-label" htmlFor="nv-passenger-name">FULL NAME</label>
                      <input id="nv-passenger-name" className="nv-input" placeholder="Enter your full name" value={passengerName} onChange={(e) => setPassengerName(e.target.value)} />
                    </div>
                    <div>
                      <label className="nv-label" htmlFor="nv-passenger-phone">PHONE (WHATSAPP)</label>
                      <input id="nv-passenger-phone" className="nv-input" placeholder="e.g. 0803..." value={passengerPhone} onChange={(e) => setPassengerPhone(e.target.value)} />
                    </div>
                    <div>
                      <label className="nv-label" htmlFor="nv-passenger-email">EMAIL (FOR RECEIPT)</label>
                      <input id="nv-passenger-email" className="nv-input" type="email" placeholder="you@example.com" value={passengerEmail} onChange={(e) => setPassengerEmail(e.target.value)} />
                    </div>
                    <div>
                      <label className="nv-label" htmlFor="nv-passenger-gender">GENDER</label>
                      <select id="nv-passenger-gender" className="nv-select" value={passengerGender} onChange={(e) => setPassengerGender(e.target.value)}>
                        <option value="Female">Female</option>
                        <option value="Male">Male</option>
                      </select>
                    </div>
                  </div>
                  {selectedSeats.length > 1 && (
                    <div style={{ background: '#FEF3C7', border: '1px solid #F9DC9E', borderRadius: 12, padding: '0.7rem 0.85rem', display: 'grid', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', fontWeight: 800, color: '#9A5B06' }}>
                        <span>Co-Passengers ({selectedSeats.length - 1} additional {selectedSeats.length === 2 ? 'seat' : 'seats'})</span>
                        <button type="button" style={{ background: 'none', border: 'none', color: '#9A5B06', fontWeight: 700, cursor: 'pointer', fontSize: '0.74rem' }} onClick={() => handleSeatCountChange(1)}>
                          Reset to 1 seat
                        </button>
                      </div>
                      <div className="nv-grid-2" style={{ gap: '0.5rem' }}>
                        {selectedSeats.slice(1).map((seatNum, idx) => (
                          <input
                            key={seatNum}
                            className="nv-input"
                            style={{ background: '#FFFFFF', padding: '0.55rem 0.7rem', fontSize: '0.82rem' }}
                            placeholder={`Seat #${seatNum} passenger name (Guest ${idx + 2})`}
                            value={coPassengerNames[seatNum] || ''}
                            onChange={(e) => setCoPassengerNames((prev) => ({ ...prev, [seatNum]: e.target.value }))}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <section className="nv-card nv-co-section nv-reveal-in" style={{ ['--nv-i' as string]: 1 } as React.CSSProperties}>
                  <div className="nv-panel-head">
                    <h3 className="nv-panel-title">2. Next of kin / emergency contact</h3>
                    <span className="nv-badge">Optional · for the manifest</span>
                  </div>
                  <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                    <div>
                      <label className="nv-label" htmlFor="nv-nok-name">NEXT OF KIN FULL NAME</label>
                      <input id="nv-nok-name" className="nv-input" placeholder="e.g. Chinedu Okafor" value={nextOfKinName} onChange={(e) => setNextOfKinName(e.target.value)} />
                    </div>
                    <div>
                      <label className="nv-label" htmlFor="nv-nok-phone">NEXT OF KIN PHONE</label>
                      <input id="nv-nok-phone" className="nv-input" placeholder="e.g. 0806..." value={nextOfKinPhone} onChange={(e) => setNextOfKinPhone(e.target.value)} />
                    </div>
                  </div>
                </section>

                <section className="nv-card nv-co-section nv-reveal-in" style={{ ['--nv-i' as string]: 2 } as React.CSSProperties}>
                  <div className="nv-panel-head">
                    <h3 className="nv-panel-title">3. Payment method</h3>
                    <span className="nv-badge nv-badge-green">Secured by Paystack</span>
                  </div>
                  <div className="nv-pay-options" role="radiogroup" aria-label="Payment method">
                    {PAYMENT_OPTIONS.map((o) => (
                      <label key={o.id} className={`nv-pay-option${paymentMethod === o.id ? ' is-selected' : ''}`}>
                        <input type="radio" name="nv-payment-method" value={o.id} checked={paymentMethod === o.id} onChange={() => setPaymentMethod(o.id)} />
                        <span className="nv-pay-text">
                          <strong>{o.title}</strong>
                          <small>{o.desc}</small>
                        </span>
                        {o.tag && <span className="nv-pay-tag">{o.tag}</span>}
                      </label>
                    ))}
                  </div>
                  {paymentMethod === 'direct_bank_transfer' && (
                    <div style={{ background: '#FAF7F2', border: '1px solid rgba(28,25,23,0.12)', borderRadius: 12, padding: '0.75rem 0.9rem', display: 'grid', gap: 6, fontSize: '0.82rem' }}>
                      <div style={{ fontWeight: 700, color: '#1C1917' }}>Direct Bank Transfer Instructions</div>
                      <div style={{ color: '#57534E' }}>
                        Transfer to <strong>Novara Global Group Ltd</strong> and send your receipt on WhatsApp to <strong>09118271561</strong> for instant confirmation.
                      </div>
                      <input
                        className="nv-input"
                        style={{ background: '#FFFFFF' }}
                        placeholder="Sender name or transfer reference (optional)"
                        value={bankTransferRef}
                        onChange={(e) => setBankTransferRef(e.target.value)}
                      />
                    </div>
                  )}
                </section>

                <section className="nv-card nv-co-section nv-reveal-in" style={{ ['--nv-i' as string]: 3 } as React.CSSProperties}>
                  <button type="button" className="nv-extras-toggle" aria-expanded={showExtras} onClick={() => setShowExtras((v) => !v)}>
                    <span className="nv-panel-title">4. Add-ons, promo &amp; City Ride pickup</span>
                    <span className="nv-extras-hint">{showExtras ? 'Hide −' : 'Optional +'}</span>
                  </button>
                  {showExtras && (
                    <div style={{ display: 'grid', gap: '0.7rem' }}>
                    <div>
                      <label className="nv-label">PROMO CODE (TRY GOSA10)</label>
                      <input className="nv-input" placeholder="GOSA10" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
                    </div>

                    <div style={{ display: 'grid', gap: 6, fontSize: '0.82rem' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={travelInsurance} onChange={(e) => setTravelInsurance(e.target.checked)} />
                        Add travel insurance (+₦500)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={extraLuggage} onChange={(e) => setExtraLuggage(e.target.checked)} />
                        Extra luggage, 1 bag (+₦1,500)
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}>
                        <input type="checkbox" checked={includeLocalPickup} onChange={(e) => setIncludeLocalPickup(e.target.checked)} />
                        Add City Ride pickup to {activeTrip.origin_terminal} (<strong>₦300/km</strong>)
                      </label>
                      {includeLocalPickup && (
                        <div style={{ background: '#FFF7ED', border: '1px solid #FCD34D', borderRadius: 12, padding: '0.75rem', display: 'grid', gap: 8 }}>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <input
                              className="nv-input"
                              style={{ flex: 1, minWidth: 210, background: '#FFFFFF' }}
                              value={pickupAddress}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPickupAddress(val);
                                const matched = matchStreetToPostal(val, originCityKey);
                                if (matched) {
                                  setPickupPostalCode(matched.postalCode);
                                  setPickupCoords({ lat: matched.lat, lng: matched.lng });
                                }
                              }}
                              placeholder={
                                originCityKey === 'Jos'
                                  ? 'Type your street, area or landmark (e.g. Rayfield, Zaramaganda, Rantya)'
                                  : 'Type your street, area or landmark (e.g. Wuse 2, Gwarinpa, Maitama)'
                              }
                            />
                            <button type="button" className="nv-btn nv-btn-outline" style={{ padding: '0.45rem 0.75rem', fontSize: '0.78rem' }} onClick={useMyGpsForPickup} disabled={locatingGps}>
                              <MapPin size={14} /> {locatingGps ? 'Locating...' : 'Use GPS'}
                            </button>
                          </div>
                          {checkoutSuggestions.length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {checkoutSuggestions.map((a) => (
                                <button
                                  key={a.postalCode}
                                  type="button"
                                  onClick={() => {
                                    setPickupAddress(a.label);
                                    setPickupPostalCode(a.postalCode);
                                    setPickupCoords({ lat: a.lat, lng: a.lng });
                                  }}
                                  style={{
                                    fontSize: '0.74rem',
                                    padding: '0.28rem 0.6rem',
                                    borderRadius: 999,
                                    border: mappedPickupPostal?.postalCode === a.postalCode ? '1.5px solid #C86D1F' : '1px solid rgba(28,25,23,0.14)',
                                    background: mappedPickupPostal?.postalCode === a.postalCode ? '#FEF3C7' : '#FFFFFF',
                                    color: '#292524',
                                    cursor: 'pointer',
                                    fontWeight: 600
                                  }}
                                >
                                  {a.label} ({a.postalCode})
                                </button>
                              ))}
                            </div>
                          )}
                          <select
                            className="nv-select"
                            style={{ background: '#FFFFFF' }}
                            value={mappedPickupPostal?.postalCode || ''}
                            onChange={(e) => {
                              const area = POSTAL_AREAS.find((a) => a.postalCode === e.target.value && a.city === originCityKey);
                              if (area) {
                                setPickupPostalCode(area.postalCode);
                                setPickupCoords({ lat: area.lat, lng: area.lng });
                                setPickupAddress(area.label);
                              }
                            }}
                          >
                            <option value="">Or choose a {originCityKey} neighborhood...</option>
                            {POSTAL_AREAS.filter((a) => a.city === originCityKey).map((a) => {
                              const km = calcRoadKm(a.lat, a.lng, originTerminalLat, originTerminalLng);
                              return (
                                <option key={a.postalCode} value={a.postalCode}>
                                  {a.label} · ~{km} km (₦{Math.round(km * DOORSTEP_RATE_PER_KM).toLocaleString()})
                                </option>
                              );
                            })}
                          </select>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#92400E' }}>
                            {mappedPickupPostal
                              ? `Matched: ${mappedPickupPostal.label} (Postal ${mappedPickupPostal.postalCode}) · `
                              : ''}
                            {pickupDistanceKm} km to {activeTrip.origin_terminal} × ₦300/km = <strong>+₦{pickupFeeNgn.toLocaleString()}</strong> (added to checkout total)
                          </div>
                        </div>
                      )}
                    </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>

          <aside className="nv-card nv-itinerary nv-reveal-in" style={{ ['--nv-i' as string]: 1 } as React.CSSProperties} aria-label="Trip itinerary">
            <h3 className="nv-panel-title">Trip itinerary</h3>
            <div className="nv-itin-leg">
              <span className="nv-leg-tag">Outbound</span>
              <div className="nv-itin-route">
                {isWithinStateTrip(activeTrip)
                  ? `${terminalLabel(activeTrip.origin_terminal)} → ${terminalLabel(activeTrip.destination_terminal)}`
                  : `${activeTrip.origin_city} → ${activeTrip.destination_city}`}
              </div>
              <div className="nv-itin-meta">
                Departs <strong>{formatDepartureClock(activeTrip.departure_time)}</strong> · {getTripDurationLabel(activeTrip)}
              </div>
              <div className="nv-itin-meta">{activeTrip.vehicle_type}</div>
              <div className="nv-itin-meta">
                Seats: <strong>{seatCount > 0 ? selectedSeats.map((s) => `#${s}`).join(', ') : '—'}</strong>
              </div>
            </div>
            <div className="nv-itin-breakdown">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#6B6258' }}>
                      Fare · {seatCount > 0 ? `${seatCount} ${seatCount === 1 ? 'seat' : 'seats'} (${selectedSeats.map((s) => `#${s}`).join(', ')})` : 'Tap seats'}
                    </span>
                    <strong>₦{baseSubtotal.toLocaleString()}</strong>
                  </div>
                  {pickupFeeNgn > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#92400E' }}>
                      <span>City Ride pickup ({pickupDistanceKm} km × ₦300/km)</span>
                      <strong>+₦{pickupFeeNgn.toLocaleString()}</strong>
                    </div>
                  )}
                  {groupDiscountNgn > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309' }}>
                      <span>Group discount (5+ seats · 5% off)</span>
                      <strong>−₦{groupDiscountNgn.toLocaleString()}</strong>
                    </div>
                  )}
                  {insuranceFee > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#6B6258' }}>Travel insurance ({seatCount}× ₦500)</span>
                      <strong>+₦{insuranceFee.toLocaleString()}</strong>
                    </div>
                  )}
                  {luggageFee > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#6B6258' }}>Extra luggage ({seatCount}× ₦1,500)</span>
                      <strong>+₦{luggageFee.toLocaleString()}</strong>
                    </div>
                  )}
                  {promoDiscountNgn > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#B45309' }}>
                      <span>Promo {promoUpper}</span>
                      <strong>−₦{promoDiscountNgn.toLocaleString()}</strong>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#6B6258' }}>Booking fee</span>
                    <strong>₦0</strong>
                  </div>
            </div>
            <div className="nv-itin-total">
              <span>Grand total</span>
              <strong>₦{totalDueNgn.toLocaleString()}</strong>
            </div>
            {err && <div className="nv-banner nv-banner-error">{err}</div>}
            {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
            {!pendingPaystack && (
              <>
                <button
                  type="button"
                  className="nv-btn nv-btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '0.85rem 1rem', fontSize: '0.95rem' }}
                  disabled={seatCount < effectiveRequestedSeats || activeAvailableSeats.length === 0 || submitting || verifyingPaystack}
                  onClick={bookTrip}
                >
                  {submitting
                    ? 'Initializing Paystack Checkout...'
                    : verifyingPaystack
                      ? 'Verifying Paystack Payment...'
                      : seatCount < effectiveRequestedSeats
                        ? `Select ${effectiveRequestedSeats - seatCount} more ${effectiveRequestedSeats - seatCount === 1 ? 'seat' : 'seats'}`
                        : paymentMethod === 'pay_at_terminal'
                          ? `Reserve ${seatCount} ${seatCount === 1 ? 'Seat' : 'Seats'} · Pay at Terminal`
                          : seatCount > 0
                            ? `Pay ₦${totalDueNgn.toLocaleString()} on Paystack (${seatCount} ${seatCount === 1 ? 'seat' : 'seats'})`
                            : 'Tap a seat'}
                </button>
              </>
            )}
            <p className="nv-itin-note">Secured by Paystack · We never store your card details</p>
          </aside>
        </div>
      )}

      {bookings.length > 0 && (
        <div className="nv-card nv-reveal-in">
          <h3 style={{ margin: '0 0 0.75rem', color: '#1C1917' }}>My Intercity Tickets</h3>
          <div className="nv-table-wrap">
            <table className="nv-table">
              <thead>
                <tr><th>Ticket Ref</th><th>Route</th><th>Departure</th><th>Seat</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={String(b.id)}>
                    <td><strong>{String(b.ticket_code)}</strong></td>
                    <td>{String(b.route_name)}</td>
                    <td>{formatDateTime(b.departure_time)}</td>
                    <td><strong>Seat #{String(b.seat_number)}</strong></td>
                    <td>
                      <span className={`nv-badge ${b.payment_status === 'cancelled' ? 'nv-badge-red' : b.checked_in || b.payment_status === 'paid' ? 'nv-badge-green' : 'nv-badge-amber'}`}>
                        {b.checked_in ? 'Checked In' : formatLabel(b.payment_status || 'confirmed')}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="nv-btn nv-btn-outline"
                        style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }}
                        onClick={() => {
                          setConfirmedTickets([b]);
                          setActiveTicketIdx(0);
                        }}
                      >
                        View Ticket
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export const AirportPage: React.FC = () => {
  const initialParams = new URLSearchParams(window.location.search);
  const [direction, setDirection] = useState<'pickup' | 'dropoff'>(
    initialParams.get('direction') === 'dropoff' ? 'dropoff' : 'pickup'
  );
  const [city, setCity] = useState<'Jos' | 'Abuja'>(
    initialParams.get('city') === 'Jos' ? 'Jos' : 'Abuja'
  );
  const [cityAddress, setCityAddress] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [flightInfo, setFlightInfo] = useState<{ airline: string; airport: string; status: string } | null>(null);
  const [luggageCount, setLuggageCount] = useState(1);
  const [meetGreet, setMeetGreet] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const airportStop =
    city === 'Abuja'
      ? { address: 'Nnamdi Azikiwe International Airport (ABV)', lat: 9.0068, lng: 7.2632 }
      : { address: 'Yakubu Gowon Airport (JOS)', lat: 9.6398, lng: 8.8691 };
  const cityStop =
    city === 'Abuja'
      ? { address: cityAddress || 'Abuja City Address', lat: 9.0765, lng: 7.4792 }
      : { address: cityAddress || 'Jos City Address', lat: 9.8524, lng: 8.9022 };

  const pickupStop = direction === 'pickup' ? airportStop : cityStop;
  const dropoffStop = direction === 'pickup' ? cityStop : airportStop;

  const requestAirportRide = async () => {
    setErr('');
    setMsg('');
    if (cityAddress.trim().length < 3) {
      setErr(direction === 'pickup' ? 'Please enter your drop-off address in the city.' : 'Please enter your pickup address in the city.');
      return;
    }
    try {
      const res = await api<{ ride: { reference_code: string; estimated_fare_ngn: number } }>('/api/rides/request', {
        method: 'POST',
        body: JSON.stringify({
          city,
          categoryCode: 'airport',
          serviceType: 'airport',
          paymentMethod: 'debit_card',
          stops: [pickupStop, dropoffStop],
          metadata: { direction, flightNumber, luggageCount, meetAndGreet: meetGreet }
        })
      });
      setMsg(
        `Airport ${direction === 'pickup' ? 'Pickup' : 'Drop-off'} ${res.ride.reference_code} requested (Est. ₦${res.ride.estimated_fare_ngn.toLocaleString()} incl. airport surcharge).`
      );
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.9rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Plane size={20} color="#B45309" />
          <h2 style={{ margin: 0 }}>Novara Airport Pickup & Drop-off</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Choose Airport Pickup (from arrivals to your destination) or Airport Drop-off (from your home/hotel straight to departures).
        </p>

        {/* Pickup vs Drop-off Toggle */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            className={`nv-btn ${direction === 'pickup' ? 'nv-btn-primary' : 'nv-btn-outline'}`}
            onClick={() => setDirection('pickup')}
          >
            Airport Pickup (From Airport)
          </button>
          <button
            type="button"
            className={`nv-btn ${direction === 'dropoff' ? 'nv-btn-primary' : 'nv-btn-outline'}`}
            onClick={() => setDirection('dropoff')}
          >
            Airport Drop-off (To Airport)
          </button>
        </div>

        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Airport Terminal</label>
            <select
              className="nv-select"
              value={city}
              onChange={(e) => setCity(e.target.value as 'Jos' | 'Abuja')}
            >
              <option value="Abuja">Abuja — Nnamdi Azikiwe (ABV)</option>
              <option value="Jos">Jos — Yakubu Gowon (JOS)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Flight Number (Optional)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input className="nv-input" placeholder="e.g. P4-7122" value={flightNumber} onChange={(e) => setFlightNumber(e.target.value)} />
              <button
                type="button"
                className="nv-btn nv-btn-outline"
                disabled={!flightNumber.trim()}
                onClick={async () => {
                  const res = await api<{ flight: { airline: string; airport: string; status: string } }>(`/api/mobility/flights/${encodeURIComponent(flightNumber)}`);
                  setFlightInfo(res.flight);
                }}
              >
                Check
              </button>
            </div>
            {flightInfo && (
              <div style={{ fontSize: '0.78rem', color: '#92400E', marginTop: 4, fontWeight: 600 }}>
                {flightInfo.airline} · {flightInfo.airport} · {flightInfo.status}
              </div>
            )}
          </div>
        </div>
        <div>
          <label className="nv-label">
            {direction === 'pickup' ? 'Drop-off Address in City' : 'Pickup Address in City'}
          </label>
          <input
            className="nv-input"
            placeholder={direction === 'pickup' ? `Enter where you're heading in ${city}` : `Enter where we should pick you up in ${city}`}
            value={cityAddress}
            onChange={(e) => setCityAddress(e.target.value)}
          />
        </div>
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Luggage Pieces</label>
            <input type="number" className="nv-input" min={0} max={10} value={luggageCount} onChange={(e) => setLuggageCount(Number(e.target.value))} />
          </div>
          <div>
            <label className="nv-label">
              {direction === 'pickup' ? 'Meet & Greet Note' : 'Pickup / Departure Note'}
            </label>
            <input
              className="nv-input"
              placeholder={direction === 'pickup' ? 'e.g. Hold name board at arrivals' : 'e.g. Gate code or departure time'}
              value={meetGreet}
              onChange={(e) => setMeetGreet(e.target.value)}
            />
          </div>
        </div>
        <button className="nv-btn nv-btn-primary" onClick={requestAirportRide}>
          {direction === 'pickup' ? 'Request Airport Pickup' : 'Request Airport Drop-off'}
        </button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <NovaraMap
          city={city}
          height={290}
          markers={[
            { id: 'ap-pickup', lat: pickupStop.lat, lng: pickupStop.lng, label: pickupStop.address, kind: 'pickup' },
            { id: 'ap-dest', lat: dropoffStop.lat, lng: dropoffStop.lng, label: dropoffStop.address, kind: 'destination' }
          ]}
        />
        <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 700, color: '#1C1917', display: 'flex', alignItems: 'center', gap: 6 }}>
            <ShieldCheck size={16} color="#B45309" /> Included with Novara Airport
          </div>
          <div style={{ color: '#475569' }}>• Verified executive & comfort vehicles with generous boot capacity</div>
          <div style={{ color: '#475569' }}>• Transparent zone-configured airport surcharge included upfront</div>
          <div style={{ color: '#475569' }}>• 4-digit PIN passenger verification at designated airport pickup bays</div>
        </div>
      </div>
    </div>
  );
};

export const DeliveryPage: React.FC = () => {
  const [city, setCity] = useState<string>('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupLat, setPickupLat] = useState(9.8524);
  const [pickupLng, setPickupLng] = useState(8.9022);
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryLat, setDeliveryLat] = useState(9.9182);
  const [deliveryLng, setDeliveryLng] = useState(8.8895);
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [parcelDescription, setParcelDescription] = useState('');
  const [sizeCategory, setSizeCategory] = useState<'small' | 'medium' | 'large'>('small');
  const [weightKg, setWeightKg] = useState(1);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const handleCityChange = (c: string) => {
    setCity(c);
    const low = c.toLowerCase();
    if (low.includes('abuja')) {
      setPickupAddress('Wuse II, Abuja FCT');
      setPickupLat(9.0765); setPickupLng(7.4792);
      setDeliveryAddress('Aguiyi Ironsi St, Maitama, Abuja');
      setDeliveryLat(9.0882); setDeliveryLng(7.4934);
    } else if (low.includes('jos') || low.includes('bukuru')) {
      setPickupAddress('Rayfield, Jos South, Plateau');
      setPickupLat(9.8524); setPickupLng(8.9022);
      setDeliveryAddress('Ahmadu Bello Way, Terminus, Jos');
      setDeliveryLat(9.9182); setDeliveryLng(8.8895);
    }
  };

  const requestDelivery = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ ride: { reference_code: string; verification_pin: string }; parcel: { delivery_pin: string }; estimate: { totalEstimated: number } }>(
        '/api/mobility/delivery/request',
        {
          method: 'POST',
          body: JSON.stringify({
            city,
            pickupAddress,
            pickupLat,
            pickupLng,
            deliveryAddress,
            deliveryLat,
            deliveryLng,
            senderName,
            senderPhone,
            receiverName,
            receiverPhone,
            parcelDescription,
            sizeCategory,
            weightKg
          })
        }
      );
      setMsg(
        `Delivery ${res.ride.reference_code} dispatched (₦${res.estimate.totalEstimated.toLocaleString()}). Pickup PIN: ${res.ride.verification_pin} · Receiver Delivery PIN: ${res.parcel.delivery_pin}`
      );
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Package size={20} color="#B45309" />
          <h2 style={{ margin: 0 }}>Novara Logistics — Parcel Delivery</h2>
        </div>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Operating City</label>
            <input
              className="nv-input"
              list="novara-delivery-cities"
              placeholder="Enter your city (e.g. Jos-Bukuru Metropolis, Abuja)"
              value={city}
              onChange={(e) => handleCityChange(e.target.value)}
            />
            <datalist id="novara-delivery-cities">
              <option value="Jos-Bukuru Metropolis" />
              <option value="Jos" />
              <option value="Bukuru" />
              <option value="Abuja" />
              <option value="Kaduna" />
              <option value="Makurdi" />
            </datalist>
          </div>
          <div>
            <label className="nv-label">Parcel Size & Weight (kg)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <select className="nv-select" value={sizeCategory} onChange={(e) => setSizeCategory(e.target.value as typeof sizeCategory)}>
                <option value="small">Small</option>
                <option value="medium">Medium</option>
                <option value="large">Large</option>
              </select>
              <input type="number" className="nv-input" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="nv-label">Pickup Address</label>
            <input className="nv-input" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Drop-off / Delivery Address</label>
            <input className="nv-input" value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Sender Name & Phone</label>
            <input className="nv-input" value={senderName} onChange={(e) => setSenderName(e.target.value)} style={{ marginBottom: 6 }} />
            <input className="nv-input" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Receiver Name & Phone</label>
            <input className="nv-input" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} style={{ marginBottom: 6 }} />
            <input className="nv-input" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="nv-label">Parcel Description & Handling Instructions</label>
          <input className="nv-input" value={parcelDescription} onChange={(e) => setParcelDescription(e.target.value)} />
        </div>
        <button className="nv-btn nv-btn-primary" onClick={requestDelivery}>Dispatch Courier Now</button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <NovaraMap
          city={city}
          height={300}
          markers={[
            { id: 'del-pickup', lat: pickupLat, lng: pickupLng, label: 'Parcel Pickup', kind: 'pickup' },
            { id: 'del-drop', lat: deliveryLat, lng: deliveryLng, label: 'Parcel Drop-off', kind: 'destination' }
          ]}
          onSelectPoint={(lat, lng) => {
            setDeliveryLat(lat);
            setDeliveryLng(lng);
            setDeliveryAddress(`Pinned Drop-off (${lat}, ${lng})`);
          }}
        />
        <div style={{ background: '#F8FAFC', padding: '0.9rem', borderRadius: 12, border: '1px solid #E2E8F0', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
          <div style={{ fontWeight: 700, color: '#1C1917', display: 'flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={16} color="#B45309" /> Dual-PIN Chain of Custody
          </div>
          <div style={{ color: '#475569' }}>• <strong>Pickup PIN</strong> confirms handoff from sender to verified Novara courier</div>
          <div style={{ color: '#475569' }}>• <strong>Receiver Delivery PIN</strong> required at drop-off to record proof of delivery</div>
          <div style={{ color: '#475569' }}>• Click anywhere on the map to adjust the exact parcel drop-off pin</div>
        </div>
      </div>
    </div>
  );
};

const CHARTER_SERVICE_OPTIONS: Array<{ id: CharterServiceType; label: string; hint: string }> = [
  { id: 'car_hire', label: 'Car rental with driver', hint: 'Hourly or daily hire with a vetted Novara chauffeur.' },
  { id: 'airport_pickup', label: 'Airport pickup / VIP transfer', hint: 'Meet & greet at ABV or Jos Yakubu Gowon Airport.' },
  { id: 'armed_escort', label: 'Armed escort / VIP security', hint: 'Escort vehicle and licensed security detail for VIP movement.' },
  { id: 'corporate_leasing', label: 'Corporate fleet leasing', hint: 'Weekly or monthly vehicles with drivers for your staff.' },
  { id: 'logistics_dispatch', label: 'Logistics & dispatch van', hint: 'Dedicated vehicle for bulk goods or event logistics.' }
];

type CharterServiceType = 'car_hire' | 'airport_pickup' | 'armed_escort' | 'corporate_leasing' | 'logistics_dispatch';

const charterVehicleLabel = (key: string) => {
  const v = VEHICLE_CLASSES.find((c) => c.key === key);
  return v ? `${v.name} (${v.seats} + Driver)` : '';
};

export const CharterPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialService = CHARTER_SERVICE_OPTIONS.find((o) => o.id === searchParams.get('service'))?.id || 'car_hire';
  const [serviceType, setServiceType] = useState<CharterServiceType>(initialService);
  const [vehicleKey, setVehicleKey] = useState<string>(
    VEHICLE_CLASSES.some((c) => c.key === searchParams.get('vehicle'))
      ? (searchParams.get('vehicle') as string)
      : initialService === 'armed_escort'
        ? 'gwagon'
        : 'sienna'
  );
  const [city, setCity] = useState<string>(searchParams.get('city') || '');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [pickupAddress, setPickupAddress] = useState(initialService === 'airport_pickup' ? "Nnamdi Azikiwe Int'l Airport (ABV)" : '');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [tripDate, setTripDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [durationHours, setDurationHours] = useState(4);
  const [passengers, setPassengers] = useState(1);
  const [armedEscort, setArmedEscort] = useState(initialService === 'armed_escort');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedVehicle = VEHICLE_CLASSES.find((c) => c.key === vehicleKey) || VEHICLE_CLASSES[0];
  const selectedService = CHARTER_SERVICE_OPTIONS.find((o) => o.id === serviceType) || CHARTER_SERVICE_OPTIONS[0];

  const submit = async () => {
    setErr('');
    setMsg('');
    if (!contactName.trim() || contactPhone.replace(/\D/g, '').length < 10) {
      setErr('Enter your name and a valid phone number so operations can send your quotation.');
      return;
    }
    if (!pickupAddress.trim() || !destinationAddress.trim() || !tripDate) {
      setErr('Enter the pickup location, destination and departure date.');
      return;
    }
    if (passengers > selectedVehicle.seats) {
      setErr(`${selectedVehicle.name} carries up to ${selectedVehicle.seats} passengers. Choose a bigger vehicle or reduce passengers.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await api<{ charter: { id: string } }>('/api/mobility/charter/request', {
        method: 'POST',
        body: JSON.stringify({
          city: city || 'Jos',
          vehicleType: charterVehicleLabel(selectedVehicle.key),
          pickupAddress,
          destinationAddress,
          tripDate,
          durationHours,
          passengers,
          notes: notes || undefined,
          contactName,
          contactPhone,
          contactEmail: contactEmail || undefined,
          serviceType,
          departureTime: departureTime || undefined,
          returnDate: returnDate || undefined,
          armedEscort: armedEscort || serviceType === 'armed_escort'
        })
      });
      setMsg(
        `Request ${res.charter.id.slice(0, 8).toUpperCase()} received. Our operations desk will call ${contactPhone} with a quotation shortly.`
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      <section className="nv-page-band nv-reveal-in">
        <span className="nv-band-eyebrow">Executive &amp; group hire</span>
        <h1 className="nv-band-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Briefcase size={26} color="#FCD34D" /> Charter a private Novara vehicle
        </h1>
        <p className="nv-band-text" style={{ maxWidth: 760 }}>
          Book a dedicated chauffeur-driven vehicle for airport transfers, VIP movement with armed escort, corporate leasing, weddings or multi-stop trips. Base rates are shown; operations confirms your final quote by phone.
        </p>
      </section>

      <div className="nv-charter-grid">
        <div className="nv-card nv-charter-form nv-reveal-in">
          {err && <div className="nv-banner nv-banner-error" style={{ margin: 0 }}>{err}</div>}
          {msg && <div className="nv-banner nv-banner-ok" style={{ margin: 0 }}>{msg}</div>}

          <div className="nv-form-section">
            <h2 className="nv-form-section-title">1. Service &amp; vehicle</h2>
            <div>
              <label className="nv-label">Service</label>
              <select className="nv-select" value={serviceType} onChange={(e) => {
                const next = e.target.value as CharterServiceType;
                setServiceType(next);
                if (next === 'armed_escort') setArmedEscort(true);
              }}>
                {CHARTER_SERVICE_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
              <div style={{ fontSize: '0.78rem', color: '#6C635B', marginTop: 4 }}>{selectedService.hint}</div>
            </div>
            <div>
              <label className="nv-label">Vehicle class</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8 }}>
                {VEHICLE_CLASSES.map((v) => {
                  const active = v.key === vehicleKey;
                  return (
                    <button
                      key={v.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setVehicleKey(v.key)}
                      style={{
                        textAlign: 'left',
                        padding: '0.6rem 0.75rem',
                        borderRadius: 12,
                        cursor: 'pointer',
                        border: active ? '1px solid #C86D1F' : '1px solid rgba(28,25,23,0.14)',
                        background: active ? '#FDF1E6' : '#FFFFFF',
                        display: 'grid',
                        gap: 2
                      }}
                    >
                      <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1A1715' }}>{v.name}</span>
                      <span style={{ fontSize: '0.74rem', color: '#6C635B' }}>
                        {v.seats} seats · from ₦{v.charterRateNgn.toLocaleString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="nv-form-section">
            <h2 className="nv-form-section-title">2. Contact details</h2>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">Full name</label>
                <input className="nv-input" placeholder="Your name or company contact" value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Phone number</label>
                <input className="nv-input" type="tel" placeholder="080..." value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Email (optional)</label>
                <input className="nv-input" type="email" placeholder="For your quotation & invoice" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="nv-form-section">
            <h2 className="nv-form-section-title">3. Trip details</h2>
            <div className="nv-form-grid">
              <div>
                <label className="nv-label">City</label>
                <select className="nv-select" value={city} onChange={(e) => setCity(e.target.value)}>
                  <option value="">Select city</option>
                  <option value="Jos">Jos / Bukuru</option>
                  <option value="Abuja">Abuja (FCT)</option>
                  <option value="Kaduna">Kaduna</option>
                  <option value="Makurdi">Makurdi</option>
                  <option value="Lagos">Lagos</option>
                </select>
              </div>
              <div>
                <label className="nv-label">Pickup location</label>
                <input className="nv-input" placeholder="Address, park or airport" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Destination / itinerary</label>
                <input className="nv-input" placeholder="Destination or list of stops" value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Departure date</label>
                <input type="date" className="nv-input" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Pickup time</label>
                <input type="time" className="nv-input" value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} />
              </div>
              <div>
                <label className="nv-label">Return date (optional)</label>
                <input type="date" className="nv-input" min={tripDate || undefined} value={returnDate} onChange={(e) => setReturnDate(e.target.value)} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label className="nv-label">Duration (hrs)</label>
                  <input type="number" className="nv-input" min={1} value={durationHours} onChange={(e) => setDurationHours(Math.max(1, Number(e.target.value) || 1))} />
                </div>
                <div>
                  <label className="nv-label">Passengers</label>
                  <input type="number" className="nv-input" min={1} max={selectedVehicle.seats} value={passengers} onChange={(e) => setPassengers(Math.max(1, Number(e.target.value) || 1))} />
                </div>
              </div>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', color: '#3F3A35', cursor: 'pointer' }}>
            <input type="checkbox" checked={armedEscort || serviceType === 'armed_escort'} disabled={serviceType === 'armed_escort'} onChange={(e) => setArmedEscort(e.target.checked)} />
            <ShieldCheck size={15} color="#C86D1F" /> Add armed escort / security detail
          </label>
          <div>
            <label className="nv-label">Notes (optional)</label>
            <textarea className="nv-input" rows={3} placeholder="Event details, luggage, extra stops..." value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '0.7rem 0.85rem', borderRadius: 12, background: '#FCF9F4', border: '1px solid rgba(28,25,23,0.08)' }}>
            <span style={{ fontSize: '0.82rem', color: '#6C635B' }}>{selectedVehicle.name} base rate</span>
            <strong style={{ color: '#1A1715' }}>from ₦{selectedVehicle.charterRateNgn.toLocaleString()}</strong>
          </div>
          <button className="nv-btn nv-btn-primary" onClick={submit} disabled={submitting}>
            {submitting ? 'Sending request...' : 'Request Quotation'}
          </button>
        </div>

        <aside className="nv-card nv-charter-aside nv-reveal-in" style={{ ['--nv-i' as string]: 1 } as React.CSSProperties}>
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#141210' }}>Novara Charter Standards</h3>
          <div style={{ display: 'grid', gap: '0.65rem' }}>
          {[
            ['Dedicated Chauffeur', 'Senior Novara-vetted driver assigned exclusively to your group schedule.'],
            ['Flexible Multi-Stop Routing', 'Intra-city executive standby or interstate packages across Jos, Abuja, Kaduna, Makurdi & Lagos.'],
            ['Armed Escort & VIP Security', 'Licensed security detail and escort vehicle on request for high-profile movement.'],
            ['Corporate Invoicing', 'Transparent quotation, VAT receipting, and dedicated operations desk support.']
          ].map(([title, desc]) => (
            <div key={title} style={{ padding: '0.85rem', borderRadius: 12, background: '#F7F3EC', border: '1px solid rgba(28,25,23,0.08)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1C1917', marginBottom: 3 }}>{title}</div>
              <div style={{ fontSize: '0.83rem', color: '#6C635B' }}>{desc}</div>
            </div>
          ))}
          </div>
        </aside>
      </div>
    </div>
  );
};

export const TerminalPortalPage: React.FC = () => {
  const [ticketCode, setTicketCode] = useState('');
  const [departures, setDepartures] = useState<Array<Record<string, unknown>>>([]);
  const [result, setResult] = useState('');
  const [err, setErr] = useState('');

  const loadDepartures = async () => {
    try {
      const res = await api<{ departures: Array<Record<string, unknown>> }>('/api/terminal/departures');
      setDepartures(res.departures);
    } catch {
      // ignore if not signed in
    }
  };

  useEffect(() => {
    loadDepartures();
  }, []);

  const checkIn = async () => {
    setErr('');
    setResult('');
    try {
      const res = await api<{ booking: { passenger_name: string; seat_number: number } }>('/api/driver/intercity/check-in', {
        method: 'POST',
        body: JSON.stringify({ ticketCode })
      });
      setResult(`Checked in ${res.booking.passenger_name} (Seat ${res.booking.seat_number}).`);
      setTicketCode('');
      loadDepartures();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const setTripStatus = async (tripId: string, status: string) => {
    try {
      await api(`/api/terminal/trips/${tripId}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setResult(`Trip status updated to ${formatLabel(status)}.`);
      loadDepartures();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <QrCode size={20} color="#B45309" />
          <h2 style={{ margin: 0 }}>Terminal Operations Portal</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Verify intercity QR tickets, manage departure boarding status, and monitor seat manifests at Jos Terminus and Abuja Utako.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {result && <div className="nv-banner nv-banner-ok"><CheckCircle2 size={14} /> {result}</div>}
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <input className="nv-input" style={{ flex: '1 1 220px' }} placeholder="Ticket code (e.g. NVT-123456)" value={ticketCode} onChange={(e) => setTicketCode(e.target.value)} />
          <button className="nv-btn nv-btn-primary" onClick={checkIn}>Check In Ticket</button>
        </div>
      </div>

      {departures.map((d) => (
        <div key={String(d.id)} className="nv-card" style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '1rem' }}>{String(d.route_name)}</strong>
                <span className="nv-badge nv-badge-green">{formatLabel(d.status)}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: 3 }}>
                Departs: <strong>{formatDateTime(d.departure_time)}</strong> · {String(d.vehicle_type)} · {String(d.available_seats)}/{String(d.total_seats)} seats free
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="nv-btn nv-btn-outline" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'boarding')}>Set Boarding</button>
              <button className="nv-btn nv-btn-navy" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'departed')}>Mark Departed</button>
              <button className="nv-btn nv-btn-primary" style={{ padding: '0.32rem 0.65rem', fontSize: '0.76rem' }} onClick={() => setTripStatus(String(d.id), 'arrived')}>Mark Arrived</button>
            </div>
          </div>
          <div style={{ fontSize: '0.84rem', color: '#475569', borderTop: '1px solid #EDF2F7', paddingTop: '0.6rem', display: 'grid', gap: 4 }}>
            {((d.passengers as Array<Record<string, unknown>>) || []).length === 0
              ? 'No passengers booked on this departure yet.'
              : ((d.passengers as Array<Record<string, unknown>>) || []).map((p) => (
                  <div key={String(p.id)} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                    <span>Seat {String(p.seat_number)} · <strong>{String(p.passenger_name)}</strong> (<code>{String(p.ticket_code)}</code>)</span>
                    <span className={`nv-badge ${p.checked_in ? 'nv-badge-green' : ''}`}>{p.checked_in ? 'Boarded ✓' : 'Awaiting Check-In'}</span>
                  </div>
                ))}
          </div>
        </div>
      ))}
    </div>
  );
};
