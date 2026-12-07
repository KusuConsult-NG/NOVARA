// Geospatial utilities for Novara Transport (PostGIS-compatible Haversine + Polygon Geofencing)

export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Ray-casting point-in-polygon check (equivalent to PostGIS ST_Covers / ST_Contains).
 * Polygon is an array of [lat, lng] vertices.
 */
export function isPointInPolygon(point: LatLng, polygon: Array<[number, number]>): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function estimateDurationMinutes(distanceKm: number, avgSpeedKmh = 32): number {
  const roadDistanceKm = distanceKm * 1.25; // urban road factor
  return Math.max(3, Math.round((roadDistanceKm / avgSpeedKmh) * 60));
}

export function estimateRoadDistanceKm(stops: LatLng[]): number {
  if (stops.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    total += haversineKm(stops[i], stops[i + 1]);
  }
  return Number((total * 1.25).toFixed(2));
}

/**
 * Validates incoming GPS coordinates and accuracy to reject invalid or stale updates (Section 47).
 */
export function validateLocationUpdate(params: {
  lat: number;
  lng: number;
  accuracyMeters: number;
  recordedAt?: string;
  maxAgeMs?: number;
  maxAccuracyMeters?: number;
}): { valid: boolean; reason?: string } {
  const {
    lat,
    lng,
    accuracyMeters,
    recordedAt,
    maxAgeMs = 120_000,
    maxAccuracyMeters = 250
  } = params;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { valid: false, reason: 'Invalid geographic coordinates' };
  }
  if (!Number.isFinite(accuracyMeters) || accuracyMeters <= 0 || accuracyMeters > maxAccuracyMeters) {
    return { valid: false, reason: `GPS accuracy ${accuracyMeters}m exceeds allowed threshold (${maxAccuracyMeters}m)` };
  }
  if (recordedAt) {
    const ts = Date.parse(recordedAt);
    if (Number.isNaN(ts)) {
      return { valid: false, reason: 'Invalid location timestamp' };
    }
    const ageMs = Date.now() - ts;
    if (ageMs > maxAgeMs) {
      return { valid: false, reason: 'Stale location update rejected' };
    }
    if (ageMs < -30_000) {
      return { valid: false, reason: 'Future location timestamp rejected' };
    }
  }
  return { valid: true };
}

/**
 * Anonymises nearby driver coordinates slightly (~150m grid) for unauthenticated/pre-booking map display
 * so individual driver identities/exact positions are not exposed publicly (Section 39 & 47).
 */
export function anonymiseCoordinate(lat: number, lng: number): LatLng {
  const grid = 0.0015;
  return {
    lat: Number((Math.round(lat / grid) * grid).toFixed(5)),
    lng: Number((Math.round(lng / grid) * grid).toFixed(5))
  };
}

export const CITY_LANDMARKS: Record<string, Array<{ name: string; address: string; lat: number; lng: number; isAirport?: boolean }>> = {
  Jos: [
    { name: 'Novara Jos Terminal (Terminus)', address: 'Ahmadu Bello Way, Terminus, Jos', lat: 9.9182, lng: 8.8895 },
    { name: 'Rayfield Government House', address: 'Rayfield, Jos South, Plateau', lat: 9.8524, lng: 8.9022 },
    { name: 'University of Jos (Permanent Site)', address: 'Bauchi Road, Jos North', lat: 9.9612, lng: 8.8914 },
    { name: 'Yakubu Gowon Airport (JOS)', address: 'Heipang, Barkin Ladi, Jos', lat: 9.6398, lng: 8.8691, isAirport: true },
    { name: 'Bukuru Express Junction', address: 'Bukuru, Jos South', lat: 9.7945, lng: 8.8648 },
    { name: 'Hill Station Hotel', address: 'Tudun Wada, Jos', lat: 9.8981, lng: 8.8789 }
  ],
  Abuja: [
    { name: 'Novara Abuja Terminal (Utako)', address: 'Utako District, Abuja FCT', lat: 9.0695, lng: 7.4418 },
    { name: 'Wuse II (Adetokunbo Ademola)', address: 'Wuse II, Abuja FCT', lat: 9.0765, lng: 7.4792 },
    { name: 'Maitama District', address: 'Aguiyi Ironsi St, Maitama, Abuja', lat: 9.0882, lng: 7.4934 },
    { name: 'Nnamdi Azikiwe International Airport (ABV)', address: 'Airport Road, Abuja FCT', lat: 9.0068, lng: 7.2632, isAirport: true },
    { name: 'Garki Area 11', address: 'Garki, Abuja FCT', lat: 9.0437, lng: 7.5015 },
    { name: 'Jabi Lake Mall', address: 'Bala Sokoto Way, Jabi, Abuja', lat: 9.0764, lng: 7.4254 }
  ]
};
