export interface PostalArea {
  postalCode: string;
  city: 'Jos' | 'Abuja';
  label: string;
  lat: number;
  lng: number;
}

export const DOORSTEP_RATE_PER_KM = 100;

export const TERMINAL_COORDS = {
  Jos: {
    name: 'Novara Jos Park (Old Airport)',
    postalCode: '930253',
    lat: 9.8588,
    lng: 8.8679
  },
  Abuja: {
    name: 'Novara Abuja Terminal (Utako)',
    postalCode: '900108',
    lat: 9.0695,
    lng: 7.4418
  }
} as const;

export const POSTAL_AREAS: PostalArea[] = [
  // Jos (Plateau State — 930xxx)
  { postalCode: '930253', city: 'Jos', label: 'Old Airport / Anglo Jos', lat: 9.8625, lng: 8.8720 },
  { postalCode: '930103', city: 'Jos', label: 'Rayfield, Jos South', lat: 9.8524, lng: 8.9022 },
  { postalCode: '930283', city: 'Jos', label: 'Dadin Kowa, Jos', lat: 9.8510, lng: 8.8605 },
  { postalCode: '930251', city: 'Jos', label: 'Hwolshe / Lowcost, Jos', lat: 9.8680, lng: 8.8620 },
  { postalCode: '930252', city: 'Jos', label: 'Rantya / State Lowcost', lat: 9.8745, lng: 8.8490 },
  { postalCode: '930241', city: 'Jos', label: 'Tudun Wada / Wildlife Park', lat: 9.8924, lng: 8.8542 },
  { postalCode: '930101', city: 'Jos', label: 'Bukuru / Gyel Junction', lat: 9.7935, lng: 8.8641 },
  { postalCode: '930214', city: 'Jos', label: 'Jos Central / Terminus', lat: 9.9182, lng: 8.8895 },
  { postalCode: '930211', city: 'Jos', label: 'Jos North / Ahmadu Bello Way', lat: 9.9240, lng: 8.8880 },
  { postalCode: '930105', city: 'Jos', label: 'Lamingo / JUTH', lat: 9.8955, lng: 8.9472 },
  { postalCode: '930222', city: 'Jos', label: 'Bauchi Road / UNIJOS', lat: 9.9502, lng: 8.8886 },
  { postalCode: '930261', city: 'Jos', label: 'Bukuru Express / Zawan', lat: 9.7760, lng: 8.8610 },
  { postalCode: '930271', city: 'Jos', label: 'Kuru / NIPSS', lat: 9.7310, lng: 8.8420 },
  { postalCode: '930104', city: 'Jos', label: 'Vom / NVRI', lat: 9.7280, lng: 8.7910 },

  // Abuja (FCT — 900xxx / 901xxx)
  { postalCode: '900108', city: 'Abuja', label: 'Utako / Jabi, Abuja', lat: 9.0762, lng: 7.4254 },
  { postalCode: '900288', city: 'Abuja', label: 'Wuse II, Abuja', lat: 9.0765, lng: 7.4792 },
  { postalCode: '900281', city: 'Abuja', label: 'Wuse Zone 1–6, Abuja', lat: 9.0643, lng: 7.4690 },
  { postalCode: '900271', city: 'Abuja', label: 'Maitama, Abuja', lat: 9.0882, lng: 7.4934 },
  { postalCode: '900211', city: 'Abuja', label: 'Central Business District', lat: 9.0579, lng: 7.4951 },
  { postalCode: '900247', city: 'Abuja', label: 'Garki Area 11, Abuja', lat: 9.0437, lng: 7.4963 },
  { postalCode: '900241', city: 'Abuja', label: 'Garki Area 1–3, Abuja', lat: 9.0350, lng: 7.4820 },
  { postalCode: '900231', city: 'Abuja', label: 'Asokoro, Abuja', lat: 9.0479, lng: 7.5248 },
  { postalCode: '900104', city: 'Abuja', label: 'Life Camp, Abuja', lat: 9.0785, lng: 7.3920 },
  { postalCode: '900109', city: 'Abuja', label: 'Gwarinpa Estate, Abuja', lat: 9.1099, lng: 7.4042 },
  { postalCode: '900110', city: 'Abuja', label: 'Lokogoma / Apo, Abuja', lat: 8.9950, lng: 7.4560 },
  { postalCode: '900107', city: 'Abuja', label: 'Lugbe / Airport Road', lat: 8.9830, lng: 7.3670 },
  { postalCode: '900102', city: 'Abuja', label: 'Kubwa, Abuja', lat: 9.1538, lng: 7.3220 },
  { postalCode: '900105', city: 'Abuja', label: 'Karu / Nyanya, Abuja', lat: 9.0180, lng: 7.5750 }
];

export function calcRoadKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h = sLat * sLat + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sLng * sLng;
  const straight = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.max(1, Math.round(straight * 1.25 * 10) / 10);
}

export function resolvePostalCode(rawCode: string, fallbackCity: 'Jos' | 'Abuja' = 'Jos'): PostalArea | null {
  const clean = rawCode.replace(/\D/g, '').slice(0, 6);
  if (clean.length < 6) return null;
  const exact = POSTAL_AREAS.find((a) => a.postalCode === clean);
  if (exact) return exact;

  if (clean.startsWith('930')) {
    const suffix = Number(clean.slice(3)) % 100;
    const latOffset = ((suffix % 10) - 4.5) * 0.011;
    const lngOffset = (Math.floor(suffix / 10) - 4.5) * 0.011;
    return {
      postalCode: clean,
      city: 'Jos',
      label: `Jos Metropolis (${clean})`,
      lat: Number((9.88 + latOffset).toFixed(4)),
      lng: Number((8.88 + lngOffset).toFixed(4))
    };
  }
  if (clean.startsWith('900') || clean.startsWith('901')) {
    const suffix = Number(clean.slice(3)) % 100;
    const latOffset = ((suffix % 10) - 4.5) * 0.012;
    const lngOffset = (Math.floor(suffix / 10) - 4.5) * 0.012;
    return {
      postalCode: clean,
      city: 'Abuja',
      label: `Abuja FCT (${clean})`,
      lat: Number((9.06 + latOffset).toFixed(4)),
      lng: Number((7.46 + lngOffset).toFixed(4))
    };
  }
  const base = TERMINAL_COORDS[fallbackCity];
  return {
    postalCode: clean,
    city: fallbackCity,
    label: `${fallbackCity} Zone (${clean})`,
    lat: Number((base.lat + 0.04).toFixed(4)),
    lng: Number((base.lng + 0.03).toFixed(4))
  };
}
