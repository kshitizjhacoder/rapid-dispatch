import type { BookingPriority, BookingStatus } from '@/types';

/** The happy path, in order. 'cancelled' sits outside it. */
export const STATUS_FLOW: readonly BookingStatus[] = [
  'requested',
  'assigned',
  'en_route',
  'at_pickup',
  'to_hospital',
  'completed',
];

export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Waiting for ambulance',
  assigned: 'Assigned',
  en_route: 'En route',
  at_pickup: 'At pickup',
  to_hospital: 'To hospital',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** The status an admin moves a trip to next (assign has its own endpoint). */
export const NEXT_STATUS: Partial<Record<BookingStatus, BookingStatus>> = {
  assigned: 'en_route',
  en_route: 'at_pickup',
  at_pickup: 'to_hospital',
  to_hospital: 'completed',
};

export const NEXT_ACTION_LABEL: Partial<Record<BookingStatus, string>> = {
  assigned: 'Mark en route',
  en_route: 'Mark at pickup',
  at_pickup: 'Mark to hospital',
  to_hospital: 'Mark completed',
};

/** Admin may cancel before the patient is on board. */
export const ADMIN_CANCELLABLE: readonly BookingStatus[] = ['requested', 'assigned', 'en_route', 'at_pickup'];

/** A user may only cancel their own booking before an ambulance is assigned. */
export const USER_CANCELLABLE: readonly BookingStatus[] = ['requested'];

export const ACTIVE_STATUSES: readonly BookingStatus[] = ['requested', 'assigned', 'en_route', 'at_pickup', 'to_hospital'];
export const FINISHED_STATUSES: readonly BookingStatus[] = ['completed', 'cancelled'];

/** API values keep the brief's names; the UI says Critical / High / Medium. */
export const PRIORITY_LABEL: Record<BookingPriority, string> = {
  critical: 'Critical',
  urgent: 'High',
  normal: 'Medium',
};

export const PRIORITY_HINT: Record<BookingPriority, string> = {
  critical: 'Life-threatening',
  urgent: 'Needs care soon',
  normal: 'Stable',
};

export const PRIORITY_RANK: Record<BookingPriority, number> = { critical: 0, urgent: 1, normal: 2 };
