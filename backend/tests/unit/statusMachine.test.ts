import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  canTransition,
  isActive,
  isCancellable,
  isTerminal,
  nextStatus,
} from '../../src/domain/statusMachine';
import { BOOKING_STATUSES, type BookingStatus } from '../../src/entities';

/** The complete set of legal moves, written out by hand from the brief. */
const LEGAL: ReadonlySet<string> = new Set([
  'requested→assigned',
  'assigned→en_route',
  'en_route→at_pickup',
  'at_pickup→to_hospital',
  'to_hospital→completed',
  'requested→cancelled',
  'assigned→cancelled',
  'en_route→cancelled',
  'at_pickup→cancelled',
]);

describe('canTransition: every from × to pair (7 × 7 = 49)', () => {
  const pairs = BOOKING_STATUSES.flatMap((from) => BOOKING_STATUSES.map((to) => [from, to] as const));

  it.each(pairs)('%s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(LEGAL.has(`${from}→${to}`));
  });

  it('allows exactly the 9 legal moves', () => {
    expect(pairs.filter(([from, to]) => canTransition(from, to))).toHaveLength(9);
  });
});

describe('nextStatus', () => {
  it.each<[BookingStatus, BookingStatus | null]>([
    ['requested', 'assigned'],
    ['assigned', 'en_route'],
    ['en_route', 'at_pickup'],
    ['at_pickup', 'to_hospital'],
    ['to_hospital', 'completed'],
    ['completed', null],
    ['cancelled', null],
  ])('%s → %s', (status, expected) => {
    expect(nextStatus(status)).toBe(expected);
  });
});

describe('cancel rules', () => {
  it('can cancel before to_hospital', () => {
    for (const s of ['requested', 'assigned', 'en_route', 'at_pickup'] as const) expect(isCancellable(s)).toBe(true);
  });

  it('cannot cancel from to_hospital, completed or cancelled', () => {
    for (const s of ['to_hospital', 'completed', 'cancelled'] as const) expect(isCancellable(s)).toBe(false);
  });
});

describe('allowedTransitions', () => {
  it('lists next step then cancel', () => {
    expect(allowedTransitions('en_route')).toEqual(['at_pickup', 'cancelled']);
    expect(allowedTransitions('to_hospital')).toEqual(['completed']);
    expect(allowedTransitions('completed')).toEqual([]);
    expect(allowedTransitions('cancelled')).toEqual([]);
  });
});

describe('isTerminal / isActive', () => {
  it('terminal = completed and cancelled', () => {
    expect(BOOKING_STATUSES.filter(isTerminal)).toEqual(['completed', 'cancelled']);
  });

  it('active = vehicle on the trip', () => {
    expect(BOOKING_STATUSES.filter(isActive)).toEqual(['assigned', 'en_route', 'at_pickup', 'to_hospital']);
  });
});
