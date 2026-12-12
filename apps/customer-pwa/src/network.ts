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
    address: 'Old Airport Roundabout, Bukuru Expressway, Jos South (Postal 930253)',
    landmark: 'Main Jos interstate boarding & City Ride pickup hub',
    hours: '5:30 AM – 1:00 AM'
  },
  {
    name: 'Rayfield & Govt House Stop',
    short: 'Rayfield & Govt House',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Rayfield Resort Road, near Little Rayfield Junction, Jos',
    landmark: 'Rayfield Roundabout / Govt House corridor',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'Terminus / Ahmadu Bello Way, Jos',
    short: 'Jos Terminus',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Ahmadu Bello Way, Terminus Commercial District, Jos',
    landmark: 'Opposite Old Terminus Market Plaza',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'Bukuru Express / Gyel Junction',
    short: 'Bukuru Express / Gyel',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Bukuru Roundabout, Jos South, Plateau State',
    landmark: 'Bukuru Low-Cost Junction',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'UNIJOS / Bauchi Road Gate',
    short: 'UNIJOS / Bauchi Road',
    city: 'Jos',
    state: 'Plateau State',
    address: 'Bauchi Road Main Campus Gate, Jos North',
    landmark: 'University of Jos main gate',
    hours: '6:00 AM – 1:00 AM'
  },
  {
    name: 'Novara Abuja Terminal (Utako)',
    short: 'Abuja Utako Terminal',
    city: 'Abuja',
    state: 'FCT',
    address: 'Obafemi Awolowo Way, Utako District, Abuja (Postal 900108)',
    landmark: 'Opposite Utako Modern Market · Parcel desk',
    hours: '5:30 AM – 10:00 PM'
  },
  {
    name: 'Abuja Wuse II Lounge',
    short: 'Abuja Wuse II Lounge',
    city: 'Abuja',
    state: 'FCT',
    address: 'Plot 142 Ahmadu Bello Way, near Riverplate Garden, Wuse II, Abuja',
    landmark: 'After NITEL Junction, Wuse II',
    hours: '5:30 AM – 11:00 PM'
  },
  {
    name: 'Maitama / Transcorp Axis',
    short: 'Maitama / Transcorp',
    city: 'Abuja',
    state: 'FCT',
    address: 'Aguiyi Ironsi Street, Maitama District, Abuja',
    landmark: 'Near Transcorp Hilton gate',
    hours: '6:00 AM – 11:00 PM'
  },
  {
    name: "Nnamdi Azikiwe Int'l Airport (ABV)",
    short: 'Abuja Airport (ABV)',
    city: 'Abuja',
    state: 'FCT',
    address: 'Domestic & International Arrivals Pickup Bay, Airport Road, Abuja',
    landmark: 'Abuja Airport arrivals terminal',
    hours: '24 hours (scheduled & on-demand)'
  },
  {
    name: 'Kaduna Kachia Road Terminal',
    short: 'Kaduna Kachia Road',
    city: 'Kaduna',
    state: 'Kaduna State',
    address: 'Plot 3 Kachia Road, opposite Kalapanzi Barracks, Kaduna South',
    landmark: 'Before Enyo Filling Station',
    hours: '6:00 AM – 8:00 PM'
  },
  {
    name: 'Makurdi High Level Park',
    short: 'Makurdi High Level',
    city: 'Makurdi',
    state: 'Benue State',
    address: 'Ishaya Bakut Way, High Level, Makurdi',
    landmark: 'Opposite Bonatex Plaza, High Level',
    hours: '6:00 AM – 8:00 PM'
  },
  {
    name: 'Lagos Jibowu Interstate Lounge',
    short: 'Lagos Jibowu',
    city: 'Lagos',
    state: 'Lagos State',
    address: '21 Ikorodu Road, Jibowu, Yaba, Lagos',
    landmark: '200m from Jibowu Bus Stop',
    hours: '5:30 AM – 9:00 PM'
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
    desc: 'Premium 5-seater with Wi-Fi and VIP rear seats on the Jos ⇄ Abuja, Kaduna and Lagos corridors.',
    amenities: ['Air Conditioning', 'Wi-Fi', 'USB Charging', 'Extra Legroom']
  },
  {
    key: 'bus12',
    name: '12-Seater Bus',
    short: '12-Seater Bus',
    tier: 'Inter-City Coach',
    seats: 12,
    charterRateNgn: 165000,
    desc: 'Dependable high-roof 12-seater for group and daily commuter departures across Jos, Abuja, Kaduna and Makurdi.',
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
    desc: 'Reclining-seat Toyota Coaster for long-haul Abuja ⇄ Lagos trips, conferences and large delegations.',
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
    hours: '7:30 AM – 7:30 PM · 406 at 6:00 PM',
    fleet: '7-Seater Metro Shuttle, Peugeot 406',
    fare: '₦200',
    fareUnit: 'per drop',
    toUrl: '/intercity?trip=trip-jos-bukuru-shuttle-1'
  },
  {
    id: 'r-jos-oa-ray',
    kind: 'within',
    tier: 'Jos City Shuttle',
    from: 'Jos Old Airport Park',
    to: 'Rayfield & Govt House',
    duration: '~25 mins',
    hours: '6:30 AM – 9:30 PM',
    fleet: '7-Seater Metro Shuttle, Peugeot 406',
    fare: '₦1,500',
    fareUnit: 'from',
    toUrl: searchUrl({ scope: 'within', from: 'Jos', originTerminal: 'Novara Jos Park (Old Airport)', destTerminal: 'Rayfield & Govt House Stop' })
  },
  {
    id: 'r-jos-uni-oa',
    kind: 'within',
    tier: 'Pickup to Park',
    from: 'UNIJOS / Bauchi Road',
    to: 'Jos Old Airport Park',
    duration: '~30 mins',
    hours: '6:15 AM – 8:00 PM',
    fleet: '7-Seater Metro Shuttle',
    fare: '₦1,500',
    fareUnit: 'from',
    toUrl: searchUrl({ scope: 'within', from: 'Jos', originTerminal: 'UNIJOS / Bauchi Road Gate', destTerminal: 'Novara Jos Park (Old Airport)' })
  },
  {
    id: 'r-abv-wuse',
    kind: 'within',
    tier: 'Airport Pickup',
    from: 'Abuja Airport (ABV)',
    to: 'Abuja Wuse II Lounge',
    duration: '~45 mins',
    hours: '24/7 airport pickup · scheduled 8 AM, 12:30 PM, 5 PM',
    fleet: 'Peugeot 406, Toyota Sienna, G-Wagon SUV',
    fare: '₦12,000',
    fareUnit: 'from',
    toUrl: searchUrl({ scope: 'within', from: 'Abuja', originTerminal: "Nnamdi Azikiwe Int'l Airport (ABV)", destTerminal: 'Abuja Wuse II Lounge' })
  },
  {
    id: 'r-abj-uta-mai',
    kind: 'within',
    tier: 'Abuja City Shuttle',
    from: 'Abuja Utako Terminal',
    to: 'Maitama / Transcorp',
    duration: '~25 mins',
    hours: '7:30 AM · 2:00 PM',
    fleet: '7-Seater Metro Shuttle, Peugeot 406',
    fare: '₦2,500',
    fareUnit: 'from',
    toUrl: searchUrl({ scope: 'within', from: 'Abuja', originTerminal: 'Novara Abuja Terminal (Utako)', destTerminal: 'Maitama / Transcorp Axis' })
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
    fleet: 'Toyota Sienna, Prestige, Peugeot 406, 12 & 14-Seater Bus',
    fare: '₦13,000',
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
    fleet: 'Toyota Sienna, Prestige, Peugeot 406, 12-Seater Bus',
    fare: '₦16,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Abuja', to: 'Jos' })
  },
  {
    id: 'r-jos-kad',
    kind: 'interstate',
    tier: 'Interstate Express',
    from: 'Jos',
    to: 'Kaduna',
    duration: '~3h 45m',
    hours: '7:30 AM · 10:30 AM',
    fleet: 'Prestige, 12-Seater Bus',
    fare: '₦13,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Jos', to: 'Kaduna' })
  },
  {
    id: 'r-abj-kad',
    kind: 'interstate',
    tier: 'Interstate Express',
    from: 'Abuja',
    to: 'Kaduna',
    duration: '~2h 30m',
    hours: '8:00 AM · 2:00 PM',
    fleet: 'Toyota Sienna, 12-Seater Bus',
    fare: '₦10,500',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Abuja', to: 'Kaduna' })
  },
  {
    id: 'r-jos-mkd',
    kind: 'interstate',
    tier: 'Interstate Express',
    from: 'Jos',
    to: 'Makurdi',
    duration: '~5h 00m',
    hours: '7:00 AM · 11:30 AM',
    fleet: '12-Seater Bus, 14-Seater Bus',
    fare: '₦14,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Jos', to: 'Makurdi' })
  },
  {
    id: 'r-abj-lag',
    kind: 'interstate',
    tier: 'Long-Haul Executive',
    from: 'Abuja',
    to: 'Lagos',
    duration: '~10h 30m',
    hours: '6:30 AM · 7:00 AM daily',
    fleet: 'VIP Coaster 24-Seater, Prestige',
    fare: '₦30,000',
    fareUnit: 'from',
    toUrl: searchUrl({ from: 'Abuja', to: 'Lagos' })
  }
];
