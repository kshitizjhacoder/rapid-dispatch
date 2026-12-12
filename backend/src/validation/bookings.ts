import { z } from 'zod';
import { BOOKING_PRIORITIES, BOOKING_STATUSES } from '../entities';
import { nameSchema, phoneSchema } from './common';

// z.guid(): any 8-4-4-4-12 hex id (the seed uses readable ids that are not RFC version-4).
export const idParamsSchema = z.object({ id: z.guid({ message: 'Must be a valid id' }) });

const pickupFromLocation = z.strictObject({
  locationId: z.number().int().positive(),
});

const pickupFromCoordinates = z.strictObject({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  address: z.string().trim().min(3, 'Address must be at least 3 characters').max(300),
});

export const createBookingSchema = z.strictObject({
  patientName: nameSchema,
  patientPhone: phoneSchema,
  /** Either a preset area, or raw coordinates with an address. */
  pickup: z.union([pickupFromLocation, pickupFromCoordinates], {
    error: 'Pickup needs either { locationId } or { lat, lng, address }',
  }),
  hospitalId: z.number().int().positive(),
  priority: z.enum(BOOKING_PRIORITIES),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

/** "requested,assigned" → ['requested', 'assigned'], each checked against the allowed values. */
function commaList<T extends string>(values: readonly [T, ...T[]]) {
  return z
    .string()
    .transform((s) => s.split(',').map((part) => part.trim()).filter(Boolean))
    .pipe(z.array(z.enum(values)).min(1));
}

export const listBookingsQuerySchema = z.object({
  status: commaList(BOOKING_STATUSES).optional(),
  priority: commaList(BOOKING_PRIORITIES).optional(),
  /** Search by vehicle registration number or driver name. */
  q: z.string().trim().min(1).max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** recent: newest first (history). priority: critical first, then oldest first (dispatch board). */
  sort: z.enum(['recent', 'priority']).default('recent'),
});
export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
