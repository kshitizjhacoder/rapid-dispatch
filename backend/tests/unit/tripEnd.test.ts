import { describe, expect, it } from 'vitest';
import { tripEndEffect, type TripForEnding } from '../../src/domain/tripEnd';

const PICKUP = { lat: 17.44, lng: 78.35 };
const HOSPITAL = { lat: 17.45, lng: 78.39 };

function trip(overrides: Partial<TripForEnding>): TripForEnding {
  return {
    from: 'to_hospital',
    to: 'completed',
    hasVehicle: true,
    toPickupKm: 4.26,
    toHospitalKm: 6.12,
    pickup: PICKUP,
    hospital: HOSPITAL,
    ...overrides,
  };
}

describe('tripEndEffect', () => {
  it('completed: vehicle free, odometer + both legs, now at the hospital', () => {
    expect(tripEndEffect(trip({}))).toEqual({ releaseVehicle: true, addOdometerKm: 10.4, newPosition: HOSPITAL });
  });

  it('cancelled from requested: no vehicle, nothing to do', () => {
    expect(tripEndEffect(trip({ from: 'requested', to: 'cancelled', hasVehicle: false, toPickupKm: null, toHospitalKm: null })))
      .toEqual({ releaseVehicle: false, addOdometerKm: 0, newPosition: null });
  });

  it('cancelled from assigned: vehicle free, had not left yet', () => {
    expect(tripEndEffect(trip({ from: 'assigned', to: 'cancelled' }))).toEqual({
      releaseVehicle: true,
      addOdometerKm: 0,
      newPosition: null,
    });
  });

  it.each(['en_route', 'at_pickup'] as const)('cancelled from %s: drove to the pickup', (from) => {
    expect(tripEndEffect(trip({ from, to: 'cancelled' }))).toEqual({
      releaseVehicle: true,
      addOdometerKm: 4.3,
      newPosition: PICKUP,
    });
  });

  it('treats missing distances as 0', () => {
    expect(tripEndEffect(trip({ toPickupKm: null, toHospitalKm: null })).addOdometerKm).toBe(0);
  });
});
