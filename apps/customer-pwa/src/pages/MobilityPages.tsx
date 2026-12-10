import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bus, Plane, Package, Briefcase, QrCode, CheckCircle2, Clock, ShieldCheck, MapPin, ChevronRight, ArrowLeft } from 'lucide-react';
import { api } from '../api';
import { formatDateTime, formatLabel } from '../format';
import { NovaraMap } from '../components/NovaraMap';
import { ETicketCard, TicketBooking } from '../components/ETicketCard';
import { DOORSTEP_RATE_PER_KM, POSTAL_AREAS, TERMINAL_COORDS, calcRoadKm, resolvePostalCode, matchStreetToPostal, suggestAreas } from '../postalCodes';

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
  // Fallback for any other custom vehicle capacity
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

function matchVehicleKey(vehicleType: string, filterKey: string): boolean {
  if (!filterKey || filterKey === 'all') return true;
  const vt = vehicleType.toLowerCase();
  if (filterKey === 'sienna') return vt.includes('sienna');
  if (filterKey === 'bus12') return vt.includes('12') || vt.includes('bus');
  if (filterKey === 'peugeot406') return vt.includes('406') || vt.includes('peugeot');
  return true;
}

function vehicleKeyFromType(vehicleType: string): 'sienna' | 'bus12' | 'peugeot406' | 'all' {
  const vt = vehicleType.toLowerCase();
  if (vt.includes('sienna')) return 'sienna';
  if (vt.includes('12') || vt.includes('bus')) return 'bus12';
  if (vt.includes('406') || vt.includes('peugeot')) return 'peugeot406';
  return 'all';
}

function isShuttleTripId(id: string): boolean {
  return id.startsWith('trip-jos-bukuru-shuttle-');
}

function formatDepartureClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Africa/Lagos' });
}

function getTimeBucket(iso: string): 'morning' | 'afternoon' | 'evening' {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'morning';
  // Africa/Lagos is UTC+1
  const watHour = (d.getUTCHours() + 1) % 24;
  if (watHour < 12) return 'morning';
  if (watHour < 17) return 'afternoon';
  return 'evening';
}

function getVehicleAmenities(vehicleType: string): string[] {
  const vt = vehicleType.toLowerCase();
  if (vt.includes('406') || vt.includes('peugeot')) {
    return ['Air Conditioning', 'Extra Legroom', 'USB Charging', 'GPS Tracking'];
  }
  if (vt.includes('sienna')) {
    return ['Air Conditioning', 'USB Charging', 'GPS Tracking', 'Luggage Bay'];
  }
  if (vt.includes('12') || vt.includes('bus')) {
    return ['Air Conditioning', 'GPS Tracking', 'Luggage Compartment', 'Group Discount (5+)'];
  }
  return ['Fixed ₦200 Fare', 'GPS Tracking', 'Instant QR Pass', 'Frequent Departures'];
}

function getTripDurationLabel(trip: IntercityTrip): string {
  if (isShuttleTripId(trip.id)) return '~25 mins';
  const vt = trip.vehicle_type.toLowerCase();
  if (vt.includes('406')) return '~3h 35m';
  if (vt.includes('sienna')) return '~3h 45m';
  return '~4h 00m';
}

export const IntercityPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFrom = searchParams.get('from');
  const initialVehicle = searchParams.get('vehicle') || 'all';
  const [bookingStep, setBookingStep] = useState<1 | 2>(1);
  const [timeFilter, setTimeFilter] = useState<'all' | 'morning' | 'afternoon' | 'evening'>('all');
  const [routeFilter, setRouteFilter] = useState<'all' | 'Jos' | 'Abuja'>(
    initialFrom === 'Jos' || initialFrom === 'Abuja' ? initialFrom : 'all'
  );
  const [vehicleFilter, setVehicleFilter] = useState<'all' | 'sienna' | 'bus12' | 'peugeot406'>(
    initialVehicle === 'sienna' || initialVehicle === 'bus12' || initialVehicle === 'peugeot406' ? initialVehicle : 'all'
  );
  const [trips, setTrips] = useState<IntercityTrip[]>([]);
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
        const shuttleMode = isShuttleTripId(tripParam || '');
        const scopedTrips = t.trips.filter((tr) =>
          shuttleMode ? isShuttleTripId(tr.id) : !isShuttleTripId(tr.id)
        );
        const pool = scopedTrips.length > 0 ? scopedTrips : t.trips;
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
    setSelectedSeats(openSeats.length > 0 ? [openSeats[0]] : []);
    setCoPassengerNames({});
    setConfirmedTickets([]);
    setPendingPaystack(null);
    const cityKey: 'Jos' | 'Abuja' = trip.origin_city === 'Abuja' ? 'Abuja' : 'Jos';
    const resolvedPostal = pickupPostalCode ? resolvePostalCode(pickupPostalCode, cityKey) : null;
    const defaultArea = resolvedPostal || POSTAL_AREAS.find((a) => a.city === cityKey) || POSTAL_AREAS[0];
    setPickupCoords({ lat: defaultArea.lat, lng: defaultArea.lng });

    if (syncUrl && !isShuttleTripId(trip.id)) {
      const nextVehicle = vehicleKeyFromType(trip.vehicle_type);
      setVehicleFilter(nextVehicle);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set('from', cityKey);
      if (nextVehicle !== 'all') nextParams.set('vehicle', nextVehicle);
      setSearchParams(nextParams, { replace: true });
    }
  };

  const handleFilterChange = (nextRoute: 'all' | 'Jos' | 'Abuja', nextVehicle: 'all' | 'sienna' | 'bus12' | 'peugeot406') => {
    setRouteFilter(nextRoute);
    setVehicleFilter(nextVehicle);
    const nextParams = new URLSearchParams(searchParams);
    if (nextRoute === 'all') nextParams.delete('from');
    else nextParams.set('from', nextRoute);
    if (nextVehicle === 'all') nextParams.delete('vehicle');
    else nextParams.set('vehicle', nextVehicle);
    setSearchParams(nextParams, { replace: true });

    const candidates = trips.filter(
      (t) =>
        !isShuttleTripId(t.id) &&
        (nextRoute === 'all' || t.origin_city === nextRoute) &&
        matchVehicleKey(t.vehicle_type, nextVehicle)
    );
    if (candidates.length > 0) {
      selectTrip(candidates[0], false);
    }
  };

  const toggleSeat = (seatNum: number) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seatNum)) {
        return prev.filter((s) => s !== seatNum);
      }
      return [...prev, seatNum].sort((a, b) => a - b);
    });
  };

  const isShuttleOnly = isShuttleTripId(searchParams.get('trip') || '');
  const baseScopedTrips = trips.filter((t) =>
    isShuttleOnly ? isShuttleTripId(t.id) : !isShuttleTripId(t.id)
  );
  // Keep all vehicles on the chosen route visible so users can easily switch to an alternative car
  const routeScopedTrips = isShuttleOnly
    ? baseScopedTrips
    : baseScopedTrips.filter((t) => routeFilter === 'all' || t.origin_city === routeFilter);
  const timeScopedTrips = routeScopedTrips.filter((t) => timeFilter === 'all' || getTimeBucket(t.departure_time) === timeFilter);
  const unsortedDisplayTrips =
    timeScopedTrips.length > 0 ? timeScopedTrips : routeScopedTrips.length > 0 ? routeScopedTrips : baseScopedTrips;
  const activeTrip =
    unsortedDisplayTrips.find((t) => t.id === selectedTripId) ||
    unsortedDisplayTrips.find((t) => matchVehicleKey(t.vehicle_type, vehicleFilter)) ||
    unsortedDisplayTrips[0] ||
    null;
  const displayTrips = unsortedDisplayTrips;
  const activeBookedSet = new Set<number>(activeTrip?.booked_seats || []);
  const activeFemaleSet = new Set<number>(activeTrip?.female_seats || []);
  const activeAvailableSeats = activeTrip ? computeAvailableSeats(activeTrip) : [];
  const activeTotalSeats = Number(activeTrip?.total_seats || 5);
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
      setErr('Please tap at least one available seat in the cabin before checking out.');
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
            ? '2px solid #F5C542'
            : isBooked
              ? '1.5px solid #CBD5E1'
              : isNextToWoman
                ? '1.5px solid #EC4899'
                : '1.5px solid #0097A1',
          background: isSelected ? '#022C33' : isBooked ? '#E2E8F0' : '#FFFFFF',
          color: isSelected ? '#FFFFFF' : isBooked ? '#94A3B8' : '#022C33',
          cursor: isBooked ? 'not-allowed' : 'pointer',
          display: 'grid',
          gap: 2,
          justifyItems: 'center',
          boxShadow: isSelected ? '0 8px 18px rgba(2, 44, 51, 0.28)' : 'none',
          transition: 'all 0.14s ease'
        }}
      >
        <span style={{ fontWeight: 800, fontSize: '0.84rem' }}>#{seatNum}</span>
        <span
          style={{
            fontSize: '0.65rem',
            fontWeight: 700,
            color: isSelected ? '#F5C542' : isBooked ? '#94A3B8' : isNextToWoman ? '#BE185D' : '#007B84'
          }}
        >
          {isBooked ? 'Taken' : isSelected ? 'Your Seat ✓' : pos.short}
        </span>
      </button>
    );
  };

  const travelDateParam = searchParams.get('date');
  const returnDateParam = searchParams.get('returnDate');

  return (
    <div style={{ display: 'grid', gap: '1.25rem' }}>
      {/* Guided Dark Petrol-Teal Step Banner (matching novararide.ng/book/search) */}
      <div
        style={{
          background: 'linear-gradient(135deg, #022C33 0%, #03414B 100%)',
          color: '#FFFFFF',
          borderRadius: 22,
          padding: '1.2rem 1.4rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.9rem'
        }}
      >
        <div style={{ display: 'grid', gap: '0.28rem' }}>
          <div className="nv-mono" style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.12em', color: '#F5C542' }}>
            {bookingStep === 1
              ? 'STEP 1 OF 2 • SELECT DEPARTURE & PICK YOUR SEAT'
              : 'STEP 2 OF 2 • PASSENGER DETAILS & PAYMENT'}
          </div>
          <h2 className="nv-display" style={{ margin: 0, fontSize: 'clamp(1.2rem, 2.8vw, 1.65rem)', fontWeight: 900, color: '#FFFFFF' }}>
            {isShuttleOnly
              ? 'Jos ↔ Bukuru Metro Shuttle (₦200 / drop)'
              : activeTrip
                ? `${activeTrip.origin_city} (${activeTrip.origin_terminal.replace('Novara ', '')}) → ${activeTrip.destination_city}`
                : 'Jos (Old Airport Park) ⇄ Abuja (Utako Terminal)'}
          </h2>
          <div style={{ fontSize: '0.8rem', color: '#DDF7F9', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span>{travelDateParam ? `Depart: ${travelDateParam}` : 'Daily Scheduled Departures'}</span>
            {returnDateParam && <span>• Return: {returnDateParam}</span>}
            <span>•</span>
            <strong style={{ color: '#F5C542' }}>
              {selectedSeats.length > 0 ? `${selectedSeats.length} ${selectedSeats.length === 1 ? 'Seat' : 'Seats'} Picked` : 'Select Seat(s)'}
            </strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {bookingStep === 2 ? (
            <button
              type="button"
              onClick={() => setBookingStep(1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '0.5rem 0.95rem',
                borderRadius: 999,
                border: '1px solid rgba(165, 237, 242, 0.35)',
                background: 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.8rem',
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={14} /> Change Departure / Seat
            </button>
          ) : (
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '0.5rem 0.95rem',
                borderRadius: 999,
                border: '1px solid rgba(165, 237, 242, 0.35)',
                background: 'rgba(255,255,255,0.1)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.8rem'
              }}
            >
              <ArrowLeft size={14} /> Modify Search
            </Link>
          )}
        </div>
      </div>

      {err && <div className="nv-banner nv-banner-error">{err}</div>}
      {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}

      {/* Confirmed E-Tickets + Driver Card */}
      {confirmedTickets.length > 0 && (
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {confirmedTickets.length > 1 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#022C33' }}>
                Group Tickets ({confirmedTickets.length}):
              </span>
              {confirmedTickets.map((tk, i) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => setActiveTicketIdx(i)}
                  className={`nv-btn ${activeTicketIdx === i ? 'nv-btn-primary' : 'nv-btn-outline'}`}
                  style={{ padding: '0.35rem 0.75rem', fontSize: '0.78rem', minHeight: 36 }}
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
              if (returnTrip) {
                selectTrip(returnTrip);
                setBookingStep(1);
              }
            }}
          />
        </div>
      )}

      {/* STEP 1: Pick Departure Time (Left) + Interactive Cabin Seat Picker (Right) */}
      {bookingStep === 1 && (
        <div className="nv-booking-split">
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h3 className="nv-display" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#022C33' }}>
                1. Pick Departure Time
              </h3>
              <span className="nv-mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#007B84' }}>
                {displayTrips.length} {displayTrips.length === 1 ? 'departure' : 'departures'}
              </span>
            </div>

            {/* Filters: Time-of-day pills + Route & Vehicle selectors */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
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
                    padding: '0.38rem 0.78rem',
                    borderRadius: 999,
                    border: timeFilter === tf.id ? '1.5px solid #022C33' : '1.5px solid #DDF7F9',
                    background: timeFilter === tf.id ? '#022C33' : '#FFFFFF',
                    color: timeFilter === tf.id ? '#FFFFFF' : '#022C33',
                    fontWeight: 700,
                    fontSize: '0.76rem',
                    cursor: 'pointer'
                  }}
                >
                  {tf.label}
                </button>
              ))}
              {!isShuttleOnly && (
                <>
                  <select
                    className="nv-select"
                    style={{ width: 'auto', minWidth: 180, height: 36, padding: '0.3rem 2rem 0.3rem 0.7rem', fontSize: '0.78rem' }}
                    value={routeFilter}
                    onChange={(e) => handleFilterChange(e.target.value as 'all' | 'Jos' | 'Abuja', vehicleFilter)}
                  >
                    <option value="all">All routes (Jos ⇄ Abuja)</option>
                    <option value="Jos">Jos (Old Airport) → Abuja</option>
                    <option value="Abuja">Abuja (Utako) → Jos</option>
                  </select>
                  <select
                    className="nv-select"
                    style={{ width: 'auto', minWidth: 185, height: 36, padding: '0.3rem 2rem 0.3rem 0.7rem', fontSize: '0.78rem' }}
                    value={vehicleFilter}
                    onChange={(e) => handleFilterChange(routeFilter, e.target.value as 'all' | 'sienna' | 'bus12' | 'peugeot406')}
                  >
                    <option value="all">All vehicles</option>
                    <option value="sienna">Toyota Sienna (5-Seater)</option>
                    <option value="bus12">12-Seater Bus</option>
                    <option value="peugeot406">Peugeot 406 (3-Seater)</option>
                  </select>
                </>
              )}
            </div>

            {/* Horizontal Departure Radio Cards */}
            <div style={{ display: 'grid', gap: '0.7rem' }}>
              {displayTrips.map((t) => {
                const openSeats = computeAvailableSeats(t);
                const totalSeats = Number(t.total_seats || 5);
                const isSelectedTrip = activeTrip?.id === t.id;
                const amenities = getVehicleAmenities(t.vehicle_type);

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectTrip(t)}
                    style={{
                      textAlign: 'left',
                      border: isSelectedTrip ? '2px solid #0097A1' : '1.5px solid #DDF7F9',
                      borderRadius: 18,
                      padding: '1rem 1.1rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '0.85rem',
                      background: isSelectedTrip ? '#F0FCFD' : '#FFFFFF',
                      boxShadow: isSelectedTrip ? '0 10px 24px rgba(0, 151, 161, 0.14)' : '0 2px 8px rgba(2, 44, 51, 0.04)',
                      cursor: 'pointer',
                      transition: 'all 0.14s ease',
                      width: '100%'
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', minWidth: 0, flex: 1 }}>
                      {/* Radio Indicator */}
                      <span
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          border: isSelectedTrip ? '6px solid #0097A1' : '2px solid #A5EDF2',
                          background: '#FFFFFF',
                          flexShrink: 0,
                          marginTop: 3
                        }}
                      />
                      <div style={{ display: 'grid', gap: '0.4rem', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 7 }}>
                          <span className="nv-display" style={{ fontWeight: 900, fontSize: '1.15rem', color: '#022C33' }}>
                            {formatDepartureClock(t.departure_time)}
                          </span>
                          <span className="nv-badge" style={{ background: '#E6F9FA', color: '#005F6B' }}>
                            {t.vehicle_type} ({totalSeats}+1)
                          </span>
                          <span className={`nv-badge ${openSeats.length > 0 ? 'nv-badge-green' : 'nv-badge-red'}`}>
                            {openSeats.length} seats open
                          </span>
                          {isSelectedTrip && (
                            <span className="nv-badge nv-badge-amber">Selected ✓</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#4A6368', fontWeight: 600 }}>
                          {t.route_name} • Hub: {t.origin_terminal} • Plate <span className="nv-mono">{t.vehicle_plate || 'NOV-001'}</span> • {getTripDurationLabel(t)}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {amenities.map((a) => (
                            <span
                              key={a}
                              style={{
                                fontSize: '0.69rem',
                                fontWeight: 600,
                                padding: '0.18rem 0.52rem',
                                borderRadius: 999,
                                background: '#FFFFFF',
                                border: '1px solid #DDF7F9',
                                color: '#4A6368'
                              }}
                            >
                              {a}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div style={{ fontSize: '0.64rem', fontWeight: 700, letterSpacing: '0.08em', color: '#4A6368' }}>PER SEAT</div>
                      <div className="nv-mono" style={{ fontSize: '1.18rem', fontWeight: 800, color: '#022C33' }}>
                        ₦{Number(t.fare_ngn).toLocaleString()}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Interactive Cabin Seat Picker */}
          {activeTrip && (
            <div className="nv-card" style={{ position: 'sticky', top: 82, display: 'grid', gap: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h3 className="nv-display" style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900, color: '#022C33' }}>
                    2. Interactive Cabin Seat Picker
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: '#4A6368', marginTop: 2 }}>
                    {activeTrip.vehicle_type} · <strong>{formatDepartureClock(activeTrip.departure_time)}</strong>
                  </div>
                </div>
                {selectedSeats.length > 0 && (
                  <span className="nv-badge nv-badge-amber">
                    <Clock size={12} /> {selectedSeats.length} held · {holdClock}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.73rem', fontWeight: 700, color: '#4A6368' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 13, height: 13, borderRadius: 4, background: '#FFFFFF', border: '1.5px solid #0097A1', display: 'inline-block' }} />
                  Available
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 13, height: 13, borderRadius: 4, background: '#022C33', border: '1.5px solid #F5C542', display: 'inline-block' }} />
                  Your Seat ✓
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
                  width: '100%',
                  margin: '0 auto',
                  background: '#F7FCFC',
                  border: '2px solid #A5EDF2',
                  borderRadius: '34px 34px 18px 18px',
                  padding: '0.95rem 1rem 1.1rem',
                  display: 'grid',
                  gap: '0.7rem'
                }}
              >
                <div
                  className="nv-mono"
                  style={{
                    textAlign: 'center',
                    fontSize: '0.67rem',
                    fontWeight: 800,
                    letterSpacing: '0.1em',
                    color: '#005F6B',
                    borderBottom: '1.5px dashed #A5EDF2',
                    paddingBottom: '0.45rem'
                  }}
                >
                  ▲ FRONT WINDSHIELD · {activeTotalSeats} + DRIVER ▲
                </div>

                {cabinRows.map((row, rIdx) => (
                  <div key={rIdx}>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#4A6368', marginBottom: 4 }}>{row.label}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${row.cols}, 1fr)`, gap: '0.5rem' }}>
                      {row.cells.map((cell, cIdx) => {
                        if (cell.kind === 'driver') {
                          return (
                            <div
                              key={`drv-${cIdx}`}
                              style={{
                                padding: '0.62rem 0.35rem',
                                borderRadius: 12,
                                background: '#022C33',
                                color: '#FFFFFF',
                                display: 'grid',
                                gap: 2,
                                justifyItems: 'center',
                                alignContent: 'center'
                              }}
                            >
                              <span style={{ fontWeight: 800, fontSize: '0.76rem' }}>DRV</span>
                              <span style={{ fontSize: '0.62rem', color: '#F5C542' }}>Driver</span>
                            </div>
                          );
                        }
                        if (cell.kind === 'gap') {
                          return (
                            <div
                              key={`gap-${cIdx}`}
                              style={{
                                borderRadius: 10,
                                border: '1px dashed #A5EDF2',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: '0.64rem',
                                color: '#4A6368',
                                fontWeight: 700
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

              <div
                style={{
                  borderTop: '1px solid #DDF7F9',
                  paddingTop: '0.8rem',
                  display: 'grid',
                  gap: '0.65rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.86rem' }}>
                  <span style={{ color: '#4A6368', fontWeight: 600 }}>
                    {seatCount > 0 ? `Selected: ${selectedSeats.map((s) => `#${s}`).join(', ')}` : 'Tap a seat above'}
                  </span>
                  <strong className="nv-mono" style={{ fontSize: '1.1rem', color: '#022C33' }}>
                    ₦{baseSubtotal.toLocaleString()}
                  </strong>
                </div>
                <button
                  type="button"
                  className="nv-btn nv-btn-primary"
                  style={{ width: '100%' }}
                  disabled={seatCount === 0}
                  onClick={() => {
                    setBookingStep(2);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  Continue to Passenger Details <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Passenger Details & Payment (Left) + Sticky Trip Itinerary Summary (Right) */}
      {bookingStep === 2 && activeTrip && (
        <div className="nv-checkout-split">
          <div className="nv-card" style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <h3 className="nv-display" style={{ margin: 0, fontSize: '1.08rem', fontWeight: 900, color: '#022C33' }}>
                1. Lead Passenger &amp; Manifest Details
              </h3>
              <span className="nv-badge nv-badge-green">Secured by Paystack</span>
            </div>

            {pendingPaystack ? (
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
            ) : (
              <>
                <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                  <div>
                    <label className="nv-label">FULL NAME (AS ON YOUR ID)</label>
                    <input className="nv-input" placeholder="Enter your full name" value={passengerName} onChange={(e) => setPassengerName(e.target.value)} />
                  </div>
                  <div>
                    <label className="nv-label">PHONE (WHATSAPP)</label>
                    <input className="nv-input" placeholder="e.g. 0803..." value={passengerPhone} onChange={(e) => setPassengerPhone(e.target.value)} />
                  </div>
                </div>

                <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                  <div>
                    <label className="nv-label">EMAIL (PAYSTACK RECEIPT)</label>
                    <input className="nv-input" type="email" placeholder="you@example.com" value={passengerEmail} onChange={(e) => setPassengerEmail(e.target.value)} />
                  </div>
                  <div>
                    <label className="nv-label">GENDER</label>
                    <select className="nv-select" value={passengerGender} onChange={(e) => setPassengerGender(e.target.value)}>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                    </select>
                  </div>
                </div>

                {selectedSeats.length > 1 && (
                  <div style={{ background: '#FEF3C7', border: '1px solid #F9DC9E', borderRadius: 12, padding: '0.7rem 0.85rem', display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', fontWeight: 800, color: '#9A5B06' }}>
                      <span>Co-Passengers ({selectedSeats.length - 1} additional {selectedSeats.length === 2 ? 'seat' : 'seats'})</span>
                      <button type="button" style={{ background: 'none', border: 'none', color: '#9A5B06', fontWeight: 700, cursor: 'pointer', fontSize: '0.74rem' }} onClick={() => setSelectedSeats([selectedSeats[0]])}>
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

                <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '0.65rem' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: '#1C1917', marginBottom: 6 }}>
                    Next of kin <span style={{ fontWeight: 500, color: '#6B6258' }}>(required for the road safety manifest)</span>
                  </div>
                  <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                    <input className="nv-input" placeholder="Next of kin name" value={nextOfKinName} onChange={(e) => setNextOfKinName(e.target.value)} />
                    <input className="nv-input" placeholder="Next of kin phone" value={nextOfKinPhone} onChange={(e) => setNextOfKinPhone(e.target.value)} />
                  </div>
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

                <div className="nv-grid-2" style={{ gap: '0.65rem' }}>
                  <div>
                    <label className="nv-label">HOW WOULD YOU LIKE TO PAY?</label>
                    <select className="nv-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      <option value="paystack_card">Paystack Card (Verve, Mastercard, Visa)</option>
                      <option value="paystack_transfer">Paystack Bank Transfer (auto-matched)</option>
                      <option value="paystack_ussd">Paystack USSD (*737#, *901#, *894#)</option>
                      <option value="wallet">Novara Wallet</option>
                      <option value="pay_at_terminal">Pay at terminal (2-hr seat hold)</option>
                    </select>
                  </div>
                  <div>
                    <label className="nv-label">PROMO CODE (TRY GOSA10)</label>
                    <input className="nv-input" placeholder="GOSA10" value={promoCode} onChange={(e) => setPromoCode(e.target.value)} />
                  </div>
                </div>

                <div
                  style={{
                    background: '#FAF7F2',
                    border: '1px solid #E2E8F0',
                    borderRadius: 12,
                    padding: '0.8rem 0.95rem',
                    display: 'grid',
                    gap: '0.35rem',
                    fontSize: '0.83rem'
                  }}
                >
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
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #CBD5E1', paddingTop: '0.45rem', marginTop: 2 }}>
                    <span style={{ fontWeight: 800, color: '#1C1917' }}>Total</span>
                    <strong style={{ fontSize: '1.15rem', color: '#1C1917' }}>₦{totalDueNgn.toLocaleString()}</strong>
                  </div>
                </div>

                <button
                  type="button"
                  className="nv-btn nv-btn-primary"
                  style={{ width: '100%', justifyContent: 'center', padding: '0.85rem 1rem', fontSize: '0.95rem' }}
                  disabled={seatCount === 0 || activeAvailableSeats.length === 0 || submitting || verifyingPaystack}
                  onClick={bookTrip}
                >
                  {submitting
                    ? 'Initializing Paystack Checkout...'
                    : verifyingPaystack
                      ? 'Verifying Paystack Payment...'
                      : paymentMethod === 'pay_at_terminal'
                        ? `Reserve ${seatCount} ${seatCount === 1 ? 'Seat' : 'Seats'} · Pay at Terminal`
                        : seatCount > 0
                          ? `Pay ₦${totalDueNgn.toLocaleString()} on Paystack (${seatCount} ${seatCount === 1 ? 'seat' : 'seats'})`
                          : 'Tap at least 1 seat'}
                </button>
                <div style={{ textAlign: 'center', fontSize: '0.72rem', color: '#6B6258' }}>
                  Secured by Paystack · We never store your card details
                </div>
              </>
            )}
          </div>

          {/* Sticky Trip Itinerary Summary Sidebar */}
          <div className="nv-card" style={{ position: 'sticky', top: 82, display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="nv-display" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#022C33' }}>
                Trip Itinerary Summary
              </h3>
              <span className="nv-badge nv-badge-amber">
                <Clock size={12} /> {holdClock}
              </span>
            </div>

            <div style={{ background: '#F0FCFD', border: '1px solid #DDF7F9', borderRadius: 14, padding: '0.85rem', display: 'grid', gap: 4 }}>
              <div className="nv-mono" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#007B84', letterSpacing: '0.08em' }}>
                OUTBOUND LEG
              </div>
              <div className="nv-display" style={{ fontWeight: 800, color: '#022C33', fontSize: '0.96rem' }}>
                {activeTrip.route_name}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#4A6368' }}>
                {formatDepartureClock(activeTrip.departure_time)} · {activeTrip.vehicle_type}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#022C33', fontWeight: 700 }}>
                Seats: {selectedSeats.map((s) => `#${s}`).join(', ')}
              </div>
            </div>

            <div style={{ display: 'grid', gap: '0.4rem', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: '#4A6368' }}>Base fare ({seatCount}× ₦{unitFare.toLocaleString()})</span>
                <strong className="nv-mono">₦{baseSubtotal.toLocaleString()}</strong>
              </div>
              {pickupFeeNgn > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#005F6B' }}>
                  <span>City Ride pickup ({pickupDistanceKm} km × ₦300)</span>
                  <strong className="nv-mono">+₦{pickupFeeNgn.toLocaleString()}</strong>
                </div>
              )}
              {groupDiscountNgn > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007B84' }}>
                  <span>Group discount (5% off)</span>
                  <strong className="nv-mono">−₦{groupDiscountNgn.toLocaleString()}</strong>
                </div>
              )}
              {insuranceFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#4A6368' }}>Travel insurance</span>
                  <strong className="nv-mono">+₦{insuranceFee.toLocaleString()}</strong>
                </div>
              )}
              {luggageFee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#4A6368' }}>Extra luggage</span>
                  <strong className="nv-mono">+₦{luggageFee.toLocaleString()}</strong>
                </div>
              )}
              {promoDiscountNgn > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#007B84' }}>
                  <span>Promo {promoUpper}</span>
                  <strong className="nv-mono">−₦{promoDiscountNgn.toLocaleString()}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1.5px solid #DDF7F9', paddingTop: '0.55rem', marginTop: 4 }}>
                <span className="nv-display" style={{ fontWeight: 900, color: '#022C33', fontSize: '0.96rem' }}>Grand Total</span>
                <strong className="nv-mono" style={{ fontSize: '1.25rem', color: '#022C33' }}>₦{totalDueNgn.toLocaleString()}</strong>
              </div>
            </div>

            {!pendingPaystack && (
              <button
                type="button"
                className="nv-btn nv-btn-primary"
                style={{ width: '100%' }}
                disabled={seatCount === 0 || activeAvailableSeats.length === 0 || submitting || verifyingPaystack}
                onClick={bookTrip}
              >
                {submitting
                  ? 'Initializing Checkout...'
                  : paymentMethod === 'pay_at_terminal'
                    ? 'Complete Reservation & Generate QR'
                    : `Confirm & Pay ₦${totalDueNgn.toLocaleString()}`}
              </button>
            )}

            <div style={{ fontSize: '0.74rem', color: '#4A6368', lineHeight: 1.5, background: '#F7FCFC', padding: '0.65rem 0.75rem', borderRadius: 10 }}>
              Arrive at <strong>{activeTrip.origin_terminal}</strong> at least 30 minutes before departure with your instant QR boarding pass.
            </div>
          </div>
        </div>
      )}

      {bookings.length > 0 && (
        <div className="nv-card">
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

export const CharterPage: React.FC = () => {
  const [city, setCity] = useState<string>('');
  const [vehicleType, setVehicleType] = useState('Toyota Sienna (5 + Driver)');
  const [pickupAddress, setPickupAddress] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [tripDate, setTripDate] = useState('');
  const [durationHours, setDurationHours] = useState(4);
  const [passengers, setPassengers] = useState(1);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const submit = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await api<{ charter: { id: string } }>('/api/mobility/charter/request', {
        method: 'POST',
        body: JSON.stringify({ city, vehicleType, pickupAddress, destinationAddress, tripDate, durationHours, passengers })
      });
      setMsg(`Charter request ${res.charter.id.slice(0, 8)} submitted for operations quotation.`);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <div className="nv-grid-2">
      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Briefcase size={20} color="#B45309" />
          <h2 style={{ margin: 0 }}>Private Vehicle Charter</h2>
        </div>
        <p style={{ margin: 0, fontSize: '0.86rem', color: '#64748B' }}>
          Reserve a dedicated chauffeur-driven vehicle for corporate delegations, weddings, state tours, or multi-stop itineraries.
        </p>
        {err && <div className="nv-banner nv-banner-error">{err}</div>}
        {msg && <div className="nv-banner nv-banner-ok">{msg}</div>}
        <div className="nv-grid-2">
          <div>
            <label className="nv-label">Operating / Origin City</label>
            <input
              className="nv-input"
              placeholder="Enter city (e.g. Jos-Bukuru Metropolis, Abuja)"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </div>
          <div>
            <label className="nv-label">Preferred Vehicle Class</label>
            <select className="nv-select" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
              <option value="Toyota Sienna (5 + Driver)">Toyota Sienna (5 + Driver)</option>
              <option value="7-Seater Metro Shuttle (7 + Driver)">7-Seater Metro Shuttle (7 + Driver)</option>
              <option value="12-Seater Bus (12 + Driver)">12-Seater Bus (12 + Driver)</option>
              <option value="Peugeot 406 (3 + Driver)">Peugeot 406 (3 + Driver)</option>
            </select>
          </div>
          <div>
            <label className="nv-label">Pickup Location</label>
            <input className="nv-input" placeholder="Enter pickup address" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Destination / Itinerary</label>
            <input className="nv-input" placeholder="Enter destination or itinerary" value={destinationAddress} onChange={(e) => setDestinationAddress(e.target.value)} />
          </div>
          <div>
            <label className="nv-label">Departure Date</label>
            <input type="date" className="nv-input" value={tripDate} onChange={(e) => setTripDate(e.target.value)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label className="nv-label">Duration (Hrs)</label>
              <input type="number" className="nv-input" min={2} value={durationHours} onChange={(e) => setDurationHours(Number(e.target.value))} />
            </div>
            <div>
              <label className="nv-label">Passengers</label>
              <input type="number" className="nv-input" min={1} value={passengers} onChange={(e) => setPassengers(Number(e.target.value))} />
            </div>
          </div>
        </div>
        <button className="nv-btn nv-btn-primary" onClick={submit}>Submit Charter Request</button>
      </div>

      <div className="nv-card" style={{ display: 'grid', gap: '0.85rem', alignContent: 'start' }}>
        <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Novara Charter Standards</h3>
        <div style={{ display: 'grid', gap: '0.65rem' }}>
          {[
            ['Dedicated Chauffeur', 'Senior Novara-vetted driver assigned exclusively to your group schedule.'],
            ['Flexible Multi-Stop Routing', 'Intra-city executive standby or inter-state Jos ↔ Abuja round-trip packages.'],
            ['Corporate Invoicing', 'Transparent quotation, VAT receipting, and dedicated operations desk support.']
          ].map(([title, desc]) => (
            <div key={title} style={{ padding: '0.85rem', borderRadius: 12, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1C1917', marginBottom: 3 }}>{title}</div>
              <div style={{ fontSize: '0.83rem', color: '#64748B' }}>{desc}</div>
            </div>
          ))}
        </div>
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
