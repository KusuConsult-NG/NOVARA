export interface PostalArea {
  postalCode: string;
  city: 'Jos' | 'Abuja';
  label: string;
  lat: number;
  lng: number;
  keywords: string[];
}

export const DOORSTEP_RATE_PER_KM = 300;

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
  {
    postalCode: '930253',
    city: 'Jos',
    label: 'Old Airport / Anglo Jos',
    lat: 9.8625,
    lng: 8.8720,
    keywords: ['old airport', 'anglo jos', 'anglo', 'yakubu gowon way', 'british america', 'giring', 'secretariat', 'secretariat junction', 'ecwa staff', 'millionaires quarter']
  },
  {
    postalCode: '930103',
    city: 'Jos',
    label: 'Rayfield, Jos South',
    lat: 9.8524,
    lng: 8.9022,
    keywords: ['rayfield', 'rayfield road', 'government house', 'gura topp', 'kwang', 'gold and base', 'abattoir', 'zaramaganda', 'yingi', 'du', 'shen', 'mai adiko']
  },
  {
    postalCode: '930283',
    city: 'Jos',
    label: 'Dadin Kowa, Jos',
    lat: 9.8510,
    lng: 8.8605,
    keywords: ['dadin kowa', 'dadinkowa', 'kangang', 'liberty boulevard', 'lowcost junction', 'yankaji']
  },
  {
    postalCode: '930251',
    city: 'Jos',
    label: 'Hwolshe / Lowcost, Jos',
    lat: 9.8680,
    lng: 8.8620,
    keywords: ['hwolshe', 'federal lowcost', 'domkat bali', 'lowcost']
  },
  {
    postalCode: '930252',
    city: 'Jos',
    label: 'Rantya / State Lowcost',
    lat: 9.8745,
    lng: 8.8490,
    keywords: ['rantya', 'state lowcost', 'miango', 'miango junction', 'wildlife road', 'kufang']
  },
  {
    postalCode: '930241',
    city: 'Jos',
    label: 'Tudun Wada / Wildlife Park',
    lat: 9.8924,
    lng: 8.8542,
    keywords: ['tudun wada', 'wildlife park', 'kabong', 'rukuba', 'rukuba road', 'jenta', 'jenta adam', 'jenta mangoro', 'apata', 'gada biyu', 'gadabiyu']
  },
  {
    postalCode: '930101',
    city: 'Jos',
    label: 'Bukuru / Gyel Junction',
    lat: 9.7935,
    lng: 8.8641,
    keywords: ['bukuru', 'gyel', 'bukuru express', 'bukuru market', 'express junction', 'mararaban jamaa', 'trade centre', 'kugiya', 'sabon barki']
  },
  {
    postalCode: '930214',
    city: 'Jos',
    label: 'Jos Central / Terminus',
    lat: 9.9182,
    lng: 8.8895,
    keywords: ['terminus', 'jos central', 'ahmadu bello', 'beach road', 'tafawa balewa', 'rwang pam', 'pankshin street', 'katako', 'laranto', 'yan trailer']
  },
  {
    postalCode: '930211',
    city: 'Jos',
    label: 'Jos North / GRA / Polo',
    lat: 9.9240,
    lng: 8.8880,
    keywords: ['jos north', 'gangare', 'dilimi', 'nasarawa gwong', 'angwan rogo', 'angwan rimi', 'polo', 'polo field', 'hill station', 'gra', 'dogon dutse', 'dogon karfe']
  },
  {
    postalCode: '930105',
    city: 'Jos',
    label: 'Lamingo / JUTH',
    lat: 9.8955,
    lng: 8.9472,
    keywords: ['lamingo', 'lamingo road', 'juth', 'teaching hospital', 'shere hills', 'liberty dam', 'yan taya']
  },
  {
    postalCode: '930222',
    city: 'Jos',
    label: 'Bauchi Road / UNIJOS',
    lat: 9.9502,
    lng: 8.8886,
    keywords: ['bauchi road', 'bauchi ring road', 'unijos', 'university of jos', 'permanent site', 'farin gada', 'naraguta', 'village hostel', 'russau', 'utan']
  },
  {
    postalCode: '930261',
    city: 'Jos',
    label: 'Bukuru Express / Zawan',
    lat: 9.7760,
    lng: 8.8610,
    keywords: ['zawan', 'zawan roundabout', 'dwei', 'bisichi', 'foron']
  },
  {
    postalCode: '930271',
    city: 'Jos',
    label: 'Kuru / NIPSS / Heipang',
    lat: 9.7310,
    lng: 8.8420,
    keywords: ['kuru', 'nipss', 'heipang', 'yakubu gowon airport', 'jos airport', 'mararaba foron']
  },
  {
    postalCode: '930104',
    city: 'Jos',
    label: 'Vom / NVRI',
    lat: 9.7280,
    lng: 8.7910,
    keywords: ['vom', 'nvri', 'vom hospital', 'chugwi', 'vwang']
  },

  // Abuja (FCT — 900xxx / 901xxx)
  {
    postalCode: '900108',
    city: 'Abuja',
    label: 'Utako / Jabi, Abuja',
    lat: 9.0762,
    lng: 7.4254,
    keywords: ['utako', 'jabi', 'jabi lake', 'jabi mall', 'berger', 'mabushi', 'kado', 'jahi', 'next cash']
  },
  {
    postalCode: '900288',
    city: 'Abuja',
    label: 'Wuse II, Abuja',
    lat: 9.0765,
    lng: 7.4792,
    keywords: ['wuse ii', 'wuse 2', 'aminu kano', 'adetokunbo ademola', 'banex', 'blantyre', 'cairo street', 'gimbiya']
  },
  {
    postalCode: '900281',
    city: 'Abuja',
    label: 'Wuse Zone 1–6, Abuja',
    lat: 9.0643,
    lng: 7.4690,
    keywords: ['wuse', 'zone 1', 'zone 2', 'zone 3', 'zone 4', 'zone 5', 'zone 6', 'zone 7', 'wuse market', 'sheraton']
  },
  {
    postalCode: '900271',
    city: 'Abuja',
    label: 'Maitama, Abuja',
    lat: 9.0882,
    lng: 7.4934,
    keywords: ['maitama', 'ministers hill', 'aguiyi ironsi', 'transcorp', 'hilton', 'ibb way', 'mississippi', 'mpape']
  },
  {
    postalCode: '900211',
    city: 'Abuja',
    label: 'Central Business District',
    lat: 9.0579,
    lng: 7.4951,
    keywords: ['cbd', 'central business', 'central area', 'federal secretariat', 'national mosque', 'eagle square', 'nnpc', 'silverbird']
  },
  {
    postalCode: '900247',
    city: 'Abuja',
    label: 'Garki Area 11, Abuja',
    lat: 9.0437,
    lng: 7.4963,
    keywords: ['area 11', 'area 10', 'area 8', 'area 7', 'garki ii', 'garki 2', 'utc', 'fcda', 'parade ground']
  },
  {
    postalCode: '900241',
    city: 'Abuja',
    label: 'Garki Area 1–3, Abuja',
    lat: 9.0350,
    lng: 7.4820,
    keywords: ['garki', 'area 1', 'area 2', 'area 3', 'garki village', 'garki market', 'durumi', 'kaura', 'games village']
  },
  {
    postalCode: '900231',
    city: 'Abuja',
    label: 'Asokoro / Guzape, Abuja',
    lat: 9.0479,
    lng: 7.5248,
    keywords: ['asokoro', 'guzape', 'aso drive', 'ecowas', 'diplomatic']
  },
  {
    postalCode: '900104',
    city: 'Abuja',
    label: 'Life Camp / Wuye, Abuja',
    lat: 9.0785,
    lng: 7.3920,
    keywords: ['life camp', 'lifecamp', 'wuye', 'karmo', 'idu', 'gishiri', 'dape']
  },
  {
    postalCode: '900109',
    city: 'Abuja',
    label: 'Gwarinpa / Katampe, Abuja',
    lat: 9.1099,
    lng: 7.4042,
    keywords: ['gwarinpa', '1st avenue', '2nd avenue', '3rd avenue', '4th avenue', '5th avenue', '6th avenue', '7th avenue', 'setraco', 'dawaki', 'katampe']
  },
  {
    postalCode: '900110',
    city: 'Abuja',
    label: 'Lokogoma / Apo, Abuja',
    lat: 8.9950,
    lng: 7.4560,
    keywords: ['lokogoma', 'apo', 'apo mechanic', 'apo resettlement', 'galadimawa', 'sunnyvale', 'kabusa', 'gudu']
  },
  {
    postalCode: '900107',
    city: 'Abuja',
    label: 'Lugbe / Airport Road',
    lat: 8.9830,
    lng: 7.3670,
    keywords: ['lugbe', 'airport road', 'fha lugbe', 'trademore', 'river park', 'pyakasa', 'chika', 'sauka', 'nnamdi azikiwe']
  },
  {
    postalCode: '900102',
    city: 'Abuja',
    label: 'Kubwa / Dutse, Abuja',
    lat: 9.1538,
    lng: 7.3220,
    keywords: ['kubwa', 'dutse', 'bwari', 'arab road', 'gado nasko', 'zuba', 'dei-dei', 'deidei']
  },
  {
    postalCode: '900105',
    city: 'Abuja',
    label: 'Karu / Nyanya, Abuja',
    lat: 9.0180,
    lng: 7.5750,
    keywords: ['karu', 'nyanya', 'mararaba', 'jikwoyi', 'kurudu', 'orozo', 'masaka', 'kugbo']
  }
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
      lng: Number((8.88 + lngOffset).toFixed(4)),
      keywords: []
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
      lng: Number((7.46 + lngOffset).toFixed(4)),
      keywords: []
    };
  }
  const base = TERMINAL_COORDS[fallbackCity];
  return {
    postalCode: clean,
    city: fallbackCity,
    label: `${fallbackCity} Zone (${clean})`,
    lat: Number((base.lat + 0.04).toFixed(4)),
    lng: Number((base.lng + 0.03).toFixed(4)),
    keywords: []
  };
}

/**
 * Matches a user-entered street name, neighborhood, landmark, or postal code
 * to its corresponding NIPOST postal code & coordinates.
 */
export function matchStreetToPostal(input: string, city: 'Jos' | 'Abuja' = 'Jos'): PostalArea | null {
  const trimmed = input.trim();
  if (trimmed.length < 2) return null;

  const postalMatch = trimmed.match(/\b(9[03]\d{4}|\d{6})\b/);
  if (postalMatch) {
    const resolved = resolvePostalCode(postalMatch[1], city);
    if (resolved) return resolved;
  }

  const q = trimmed.toLowerCase();
  const cityAreas = POSTAL_AREAS.filter((a) => a.city === city);
  const allAreas = [...cityAreas, ...POSTAL_AREAS.filter((a) => a.city !== city)];

  let best: PostalArea | null = null;
  let bestScore = 0;

  for (const area of allAreas) {
    const cityBonus = area.city === city ? 10 : 0;
    const labelLower = area.label.toLowerCase();
    if (q.includes(labelLower) || labelLower.includes(q)) {
      const score = labelLower.length + cityBonus + 20;
      if (score > bestScore) {
        bestScore = score;
        best = area;
      }
    }
    for (const kw of area.keywords) {
      if (q.includes(kw) || (q.length >= 3 && kw.includes(q))) {
        const score = kw.length + cityBonus + (q.includes(kw) ? 15 : 5);
        if (score > bestScore) {
          bestScore = score;
          best = area;
        }
      }
    }
  }

  return best;
}

export function suggestAreas(input: string, city: 'Jos' | 'Abuja' = 'Jos'): PostalArea[] {
  const q = input.trim().toLowerCase();
  const cityAreas = POSTAL_AREAS.filter((a) => a.city === city);
  if (q.length < 2) return [];
  return cityAreas
    .filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.postalCode.includes(q) ||
        a.keywords.some((kw) => kw.includes(q) || q.includes(kw))
    )
    .slice(0, 5);
}
