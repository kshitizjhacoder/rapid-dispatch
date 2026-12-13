import { describe, expect, it } from 'vitest';
import { etaMinutes, haversineKm, roadKm } from '../../src/domain/geo';

const GACHIBOWLI = { lat: 17.4401, lng: 78.3489 };
const SECUNDERABAD = { lat: 17.4399, lng: 78.4983 };

describe('haversineKm', () => {
  it('is 0 for the same point', () => {
    expect(haversineKm(GACHIBOWLI, GACHIBOWLI)).toBe(0);
  });

  it('one degree of latitude ≈ 111.19 km', () => {
    expect(haversineKm({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111.195, 2);
  });

  it('Gachibowli → Secunderabad ≈ 15.9 km in a straight line', () => {
    expect(haversineKm(GACHIBOWLI, SECUNDERABAD)).toBeCloseTo(15.86, 1);
  });

  it('is symmetric', () => {
    expect(haversineKm(GACHIBOWLI, SECUNDERABAD)).toBe(haversineKm(SECUNDERABAD, GACHIBOWLI));
  });
});

describe('roadKm', () => {
  it('applies the 1.3 road factor and rounds to 2 decimals', () => {
    const km = roadKm(GACHIBOWLI, SECUNDERABAD);
    expect(km).toBeCloseTo(haversineKm(GACHIBOWLI, SECUNDERABAD) * 1.3, 2);
    expect(Number.isInteger(km * 100) || Math.abs(km * 100 - Math.round(km * 100)) < 1e-9).toBe(true);
  });
});

describe('etaMinutes (25 km/h)', () => {
  it.each([
    [0, 1], // never 0: there is always some time to get moving
    [0.1, 1],
    [25, 60],
    [10, 24],
    [10.01, 25], // rounds up
  ])('%s km → %s min', (km, minutes) => {
    expect(etaMinutes(km)).toBe(minutes);
  });
});
