import { ACTIVE_BOOKING_STATUSES, type BookingStatus } from '../entities';

/**
 * The only forward path a booking can take:
 *   requested → assigned → en_route → at_pickup → to_hospital → completed
 * plus a side exit to 'cancelled' from any status before to_hospital.
 * Every other move is invalid (the API answers 409).
 */
export const STATUS_FLOW = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
] as const satisfies readonly BookingStatus[];

export const CANCELLABLE_STATUSES = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
] as const satisfies readonly BookingStatus[];

export const TERMINAL_STATUSES = ['completed', 'cancelled'] as const satisfies readonly BookingStatus[];

/** The next status in the flow, or null when there is none (completed, cancelled). */
export function nextStatus(status: BookingStatus): BookingStatus | null {
  const index = (STATUS_FLOW as readonly BookingStatus[]).indexOf(status);
  if (index === -1 || index === STATUS_FLOW.length - 1) return null;
  return STATUS_FLOW[index + 1]!;
}

export function isCancellable(status: BookingStatus): boolean {
  return (CANCELLABLE_STATUSES as readonly BookingStatus[]).includes(status);
}

export function isTerminal(status: BookingStatus): boolean {
  return (TERMINAL_STATUSES as readonly BookingStatus[]).includes(status);
}

/** True while a vehicle is on the trip. */
export function isActive(status: BookingStatus): boolean {
  return (ACTIVE_BOOKING_STATUSES as readonly BookingStatus[]).includes(status);
}

/** Every status this one may move to: its next step and/or 'cancelled'. */
export function allowedTransitions(from: BookingStatus): BookingStatus[] {
  const allowed: BookingStatus[] = [];
  const next = nextStatus(from);
  if (next) allowed.push(next);
  if (isCancellable(from)) allowed.push('cancelled');
  return allowed;
}

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return allowedTransitions(from).includes(to);
}
