export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

/** Roads are longer than a straight line; 1.3 is a common rule of thumb for cities. */
export const ROAD_FACTOR = 1.3;

/** Assumed average ambulance speed in city traffic. */
export const AVERAGE_SPEED_KMPH = 25;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle ("straight-line") distance between two points, in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Estimated road distance in km, rounded to 2 decimals (matches the numeric(6,2) columns). */
export function roadKm(a: LatLng, b: LatLng): number {
  return Math.round(haversineKm(a, b) * ROAD_FACTOR * 100) / 100;
}

/** Minutes to cover a road distance at the average speed. Rounded up; at least 1. */
export function etaMinutes(km: number): number {
  return Math.max(1, Math.ceil((km / AVERAGE_SPEED_KMPH) * 60));
}
