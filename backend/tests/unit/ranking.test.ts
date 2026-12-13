import { describe, expect, it } from 'vitest';
import { isAlsFallback, isDispatchable, rankVehicles, type RankableVehicle } from '../../src/domain/ranking';

const PICKUP = { lat: 17.44, lng: 78.35 };

/** A vehicle `km` km (straight line, roughly) north of the pickup. */
function vehicle(id: string, type: 'ALS' | 'BLS', km: number, extra: Partial<RankableVehicle> = {}): RankableVehicle {
  return {
    id,
    type,
    lat: PICKUP.lat + km / 111.195,
    lng: PICKUP.lng,
    condition: 'active',
    availability: 'available',
    hasDriver: true,
    ...extra,
  };
}

const ids = (ranked: { vehicle: { id: string } }[]) => ranked.map((r) => r.vehicle.id);

describe('rankVehicles', () => {
  const fleet = [vehicle('bls-1km', 'BLS', 1), vehicle('als-5km', 'ALS', 5), vehicle('bls-3km', 'BLS', 3), vehicle('als-2km', 'ALS', 2)];

  it('critical: every ALS before any BLS, each group nearest first', () => {
    expect(ids(rankVehicles('critical', PICKUP, fleet))).toEqual(['als-2km', 'als-5km', 'bls-1km', 'bls-3km']);
  });

  it('critical: picks an ALS even when a BLS is closer', () => {
    const [top] = rankVehicles('critical', PICKUP, fleet);
    expect(top!.vehicle.id).toBe('als-2km');
    expect(isAlsFallback('critical', top!.vehicle)).toBe(false);
  });

  it('critical: falls back to the nearest BLS when no ALS is dispatchable', () => {
    const noFreeAls = fleet.map((v) => (v.type === 'ALS' ? { ...v, availability: 'busy' as const } : v));
    const [top] = rankVehicles('critical', PICKUP, noFreeAls);
    expect(top!.vehicle.id).toBe('bls-1km');
    expect(isAlsFallback('critical', top!.vehicle)).toBe(true);
  });

  it.each(['urgent', 'normal'] as const)('%s: nearest first, any type', (priority) => {
    expect(ids(rankVehicles(priority, PICKUP, fleet))).toEqual(['bls-1km', 'als-2km', 'bls-3km', 'als-5km']);
  });

  it('excludes busy, broken-down and driverless vehicles', () => {
    const ranked = rankVehicles('normal', PICKUP, [
      vehicle('busy', 'BLS', 0.5, { availability: 'busy' }),
      vehicle('broken', 'BLS', 0.6, { condition: 'breakdown' }),
      vehicle('no-driver', 'BLS', 0.7, { hasDriver: false }),
      vehicle('ok', 'BLS', 9),
    ]);
    expect(ids(ranked)).toEqual(['ok']);
  });

  it('returns an empty list when nothing is dispatchable', () => {
    expect(rankVehicles('critical', PICKUP, [])).toEqual([]);
    expect(rankVehicles('critical', PICKUP, [vehicle('busy', 'ALS', 1, { availability: 'busy' })])).toEqual([]);
  });

  it('adds road distance and ETA', () => {
    const [top] = rankVehicles('normal', PICKUP, [vehicle('v', 'BLS', 10)]);
    expect(top!.distanceKm).toBeCloseTo(13, 1); // 10 km × 1.3
    expect(top!.etaMinutes).toBe(32); // 13 km at 25 km/h, rounded up
  });

  it('breaks distance ties by id, so the order is stable', () => {
    const ranked = rankVehicles('normal', PICKUP, [vehicle('b', 'BLS', 2), vehicle('a', 'BLS', 2)]);
    expect(ids(ranked)).toEqual(['a', 'b']);
  });

  it('keeps extra fields on the vehicle', () => {
    const [top] = rankVehicles('normal', PICKUP, [{ ...vehicle('v', 'BLS', 1), registrationNumber: 'TS09EA1001' }]);
    expect(top!.vehicle.registrationNumber).toBe('TS09EA1001');
  });

  it('does not mutate the input array', () => {
    const input = [...fleet];
    rankVehicles('critical', PICKUP, input);
    expect(input).toEqual(fleet);
  });
});

describe('isDispatchable', () => {
  it('needs active + available + driver', () => {
    expect(isDispatchable(vehicle('v', 'BLS', 1))).toBe(true);
    expect(isDispatchable(vehicle('v', 'BLS', 1, { condition: 'breakdown' }))).toBe(false);
    expect(isDispatchable(vehicle('v', 'BLS', 1, { availability: 'busy' }))).toBe(false);
    expect(isDispatchable(vehicle('v', 'BLS', 1, { hasDriver: false }))).toBe(false);
  });
});
