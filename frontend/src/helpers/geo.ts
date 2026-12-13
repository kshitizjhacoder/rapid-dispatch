import type { LatLng } from '@/types';

/** Straight-line distance in km (haversine). Only used to pre-select the nearest hospital. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function nearest<T extends LatLng>(from: LatLng, items: readonly T[]): T | undefined {
  let best: T | undefined;
  let bestKm = Infinity;
  for (const item of items) {
    const km = distanceKm(from, item);
    if (km < bestKm) {
      best = item;
      bestKm = km;
    }
  }
  return best;
}
