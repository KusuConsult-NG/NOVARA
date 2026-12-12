// Shared Novara network data: terminals, vehicle classes and route cards.
// Terminal names match the `origin_terminal` / `destination_terminal` strings stored on intercity trips.

export type NetworkCity = 'Jos' | 'Abuja' | 'Kaduna' | 'Makurdi' | 'Lagos';

export interface Terminal {
  name: string;
  short: string;
  city: NetworkCity;
  state: string;
  address: string;
  landmark: string;
  hours: string;
}

export const TERMINALS: Terminal[] = [
  {
    name: 'Novara Jos Park (Old Airport)',
    short: 'Jos Old Airport Park',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Old Airport Junction, Jos South, Plateau State',
    landmark: 'Postal 930253 · Main Jos ⇄ Abuja boarding & City Ride pickup hub',
    hours: '5:30 AM – 8:00 PM'
  },
  {
    name: 'Terminus / Ahmadu Bello Way, Jos',
    short: 'Jos Terminus',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Terminus / Ahmadu Bello Way, Jos',
    landmark: 'Jos–Bukuru Metro Shuttle stop · Fixed ₦200 / drop',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'Bukuru Express / Gyel Junction',
    short: 'Bukuru Express / Gyel',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Bukuru Express / Gyel, Jos South, Plateau State',
    landmark: 'Jos–Bukuru Metro Shuttle stop · Fixed ₦200 / drop',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'Novara Abuja Terminal (Utako)',
    short: 'Abuja Utako Terminal',
    city: 'Abuja',
    state: 'FCT',
    address: 'Obafemi Awolowo Way, Utako District, Abuja FCT',
    landmark: 'Postal 900108 · Opposite Utako Modern Market · Parcel desk',
    hours: '5:30 AM – 8:00 PM'
  }
];

export function terminalByName(name: string): Terminal | undefined {
  return TERMINALS.find((t) => t.name === name);
}

export function terminalLabel(name: string): string {
  return terminalByName(name)?.short || name;
}

export type VehicleKey = 'shuttle' | 'peugeot406' | 'sienna' | 'gwagon' | 'prestige' | 'bus12' | 'bus14' | 'coaster';
export type VehicleFilterKey = VehicleKey | 'all';

export interface VehicleClass {
  key: VehicleKey;
  name: string;
  short: string;
  tier: string;
  seats: number;
  charterRateNgn: number;
  desc: string;
  amenities: string[];
}

export const VEHICLE_CLASSES: VehicleClass[] = [
  {
    key: 'shuttle',
    name: '7-Seater Metro Shuttle',
    short: 'Metro Shuttle',
    tier: 'City Shuttle',
    seats: 7,
    charterRateNgn: 55000,
    desc: 'Air-conditioned 7-seater mini-shuttle running the Jos City Shuttle (6 AM – 1 AM), park pickups and Abuja city loops.',
    amenities: ['Air Conditioning', 'GPS Tracking', 'USB Charging', 'Luggage Compartment']
  },
  {
    key: 'peugeot406',
    name: 'Peugeot 406',
    short: 'Peugeot 406',
    tier: 'Executive Sedan',
    seats: 3,
    charterRateNgn: 85000,
    desc: 'Fast, quiet saloon with extra rear legroom — ideal for business travellers, airport pickups and direct interstate runs.',
    amenities: ['Air Conditioning', 'Extra Legroom', 'USB Charging', 'GPS Tracking']
  },
  {
    key: 'sienna',
    name: 'Toyota Sienna',
    short: 'Sienna',
    tier: 'Inter-City Express',
    seats: 5,
    charterRateNgn: 115000,
    desc: 'Spacious minivan with cold A/C, individual window seats and a generous luggage bay for interstate express trips.',
    amenities: ['Air Conditioning', 'USB Charging', 'Extra Legroom', 'GPS Tracking', 'Luggage Bay']
  },
  {
    key: 'gwagon',
    name: 'VIP G-Wagon & Executive SUV',
    short: 'G-Wagon SUV',
    tier: 'VIP & Security',
    seats: 4,
    charterRateNgn: 280000,
    desc: 'Mercedes-Benz G-Wagon and executive SUVs for VIP airport pickups, convoys and escorted movement.',
    amenities: ['Air Conditioning', 'Wi-Fi', 'USB Charging', 'Extra Legroom']
  },
  {
    key: 'prestige',
    name: 'Prestige 5-Seater',
    short: 'Prestige',
    tier: 'Premium Interstate',
    seats: 5,
    charterRateNgn: 135000,
    desc: 'Premium 5-seater with Wi-Fi and VIP rear seats for executive charters.',
    amenities: ['Air Conditioning', 'Wi-Fi', 'USB Charging', 'Extra Legroom']
  },
  {
    key: 'bus12',
    name: '12-Seater Bus',
    short: '12-Seater Bus',
    tier: 'Inter-City Coach',
    seats: 12,
    charterRateNgn: 165000,
    desc: 'Dependable high-roof 12-seater for group and daily commuter departures between Jos and Abuja.',
    amenities: ['Air Conditioning', 'USB Charging', 'GPS Tracking', 'Luggage Compartment', 'Group Discount (5+)']
  },
  {
    key: 'bus14',
    name: 'Shuttle Bus 14-Seater',
    short: '14-Seater Bus',
    tier: 'Group Coach',
    seats: 14,
    charterRateNgn: 175000,
    desc: 'Roomy 14-seater for budget interstate travel, church and school groups, and event shuttles.',
    amenities: ['Air Conditioning', 'GPS Tracking', 'Luggage Compartment', 'Group Discount (5+)']
  },
  {
    key: 'coaster',
    name: 'VIP Coaster 24-Seater',
    short: 'Coaster',
    tier: 'Long-Haul Executive',
    seats: 24,
    charterRateNgn: 320000,
    desc: 'Reclining-seat Toyota Coaster for long-haul charters, conferences and large delegations.',
    amenities: ['Air Conditioning', 'Wi-Fi', 'USB Charging', 'Reclining Seats']
  }
];

export function vehicleKeyFromType(vehicleType: string): VehicleFilterKey {
  const vt = vehicleType.toLowerCase();
  if (vt.includes('g-wagon') || vt.includes('gwagon') || vt.includes('suv')) return 'gwagon';
  if (vt.includes('coaster') || vt.includes('24')) return 'coaster';
  if (vt.includes('prestige')) return 'prestige';
  if (vt.includes('14')) return 'bus14';
  if (vt.includes('sienna')) return 'sienna';
  if (vt.includes('406') || vt.includes('peugeot')) return 'peugeot406';
  if (vt.includes('12') || vt.includes('bus') || vt.includes('hiace')) return 'bus12';
  if (vt.includes('shuttle') || vt.includes('every')) return 'shuttle';
  return 'all';
}

export function vehicleClassFor(vehicleType: string): VehicleClass | undefined {
  const key = vehicleKeyFromType(vehicleType);
  return VEHICLE_CLASSES.find((v) => v.key === key);
}

export function matchVehicleKey(vehicleType: string, filterKey: string): boolean {
  if (!filterKey || filterKey === 'all') return true;
  return vehicleKeyFromType(vehicleType) === filterKey;
}

export function getShortVehicleName(vehicleType: string): string {
  return vehicleClassFor(vehicleType)?.short || vehicleType;
}

export function getVehicleAmenities(vehicleType: string, fareNgn?: number): string[] {
  const cls = vehicleClassFor(vehicleType);
  if (cls?.key === 'shuttle' && fareNgn !== undefined && fareNgn <= 200) return ['Fixed ₦200', 'GPS', 'Instant QR'];
  return cls ? cls.amenities : ['Air Conditioning', 'GPS Tracking'];
}

const DURATIONS: Record<string, string> = {
  'Jos>Abuja': '~4h 00m',
  'Abuja>Jos': '~4h 00m',
  'Jos>Kaduna': '~3h 45m',
  'Abuja>Kaduna': '~2h 30m',
  'Jos>Makurdi': '~5h 00m',
  'Abuja>Lagos': '~10h 30m'
};

export function getRouteDuration(trip: { origin_city: string; destination_city: string; origin_terminal: string; destination_terminal: string; vehicle_type: string }): string {
  if (trip.origin_city === trip.destination_city || trip.destination_city === 'Bukuru') {
    if (trip.origin_terminal.includes('Airport (ABV)') || trip.origin_terminal.includes("Int'l Airport")) return '~45 mins';
    if (trip.origin_terminal.startsWith('Terminus')) return '~35 mins';
    if (trip.origin_terminal.startsWith('UNIJOS')) return '~30 mins';
    return '~25 mins';
  }
  const key = `${trip.origin_city}>${trip.destination_city}`;
  if (key === 'Jos>Abuja' || key === 'Abuja>Jos') {
    const vt = trip.vehicle_type.toLowerCase();
    if (vt.includes('406')) return '~3h 35m';
    if (vt.includes('sienna') || vt.includes('prestige')) return '~3h 45m';
  }
  return DURATIONS[key] || '~4h 00m';
}

/** A trip is within-state when it starts and ends in the same city (Jos city shuttle, Abuja airport & city rides). */
export function isWithinStateTrip(trip: { id: string; origin_city: string; destination_city: string }): boolean {
  return trip.id.startsWith('trip-jos-bukuru-shuttle-') || trip.origin_city === trip.destination_city;
}

export interface RouteCard {
  id: string;
  kind: 'interstate' | 'within';
  tier: string;
  from: string;
  to: string;
  duration: string;
  hours: string;
  fleet: string;
  fare: string;
  fareUnit: string;
  toUrl: string;
}

const searchUrl = (params: Record<string, string>) => `/intercity?${new URLSearchParams(params).toString()}`;

export const ROUTE_CARDS: RouteCard[] = [
  {
    id: 'r-jos-shuttle',
    kind: 'within',
    tier: 'Jos Metro Shuttle',
    from: 'Jos Terminus',
    to: 'Bukuru Express / Gyel',
    duration: '~35 mins',
    hours: '7:30 AM – 7:30 PM',
    fleet: '7-Seater Metro Shuttle',
    fare: '₦200',
    fareUnit: 'per drop',
    toUrl: '/intercity?trip=trip-jos-bukuru-shuttle-1'
  },
  {
    id: 'r-city-ride',
    kind: 'within',
    tier: 'On-Demand City Ride',
    from: 'Your Street / Estate',
    to: 'Any park or citywide',
    duration: 'Instant',
    hours: 'Jos & Abuja · Street-matched pickup',
    fleet: 'Economy, Comfort & Executive cars',
    fare: '₦300',
    fareUnit: 'per km',
    toUrl: '/ride'
  },
  {
    id: 'r-jos-abj',
    kind: 'interstate',
    tier: 'Interstate Flagship',
    from: 'Jos',
    to: 'Abuja',
    duration: '~4h 00m',
    hours: '6:30 AM – 3:30 PM',
    fleet: 'Toyota Sienna, Peugeot 406, 12-Seater Bus',
    fare: '₦16,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Jos', to: 'Abuja' })
  },
  {
    id: 'r-abj-jos',
    kind: 'interstate',
    tier: 'Interstate Flagship',
    from: 'Abuja',
    to: 'Jos',
    duration: '~4h 00m',
    hours: '7:00 AM – 4:00 PM',
    fleet: 'Toyota Sienna, Peugeot 406, 12-Seater Bus',
    fare: '₦16,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Abuja', to: 'Jos' })
  }
];
