import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { BookingView } from '../repositories/bookingRepo';

/**
 * Events are plain JSON, so the same payload works in memory and on SQS.
 * eventId lets a consumer ignore a duplicate (SQS delivers at least once).
 */
const base = {
  eventId: z.string().min(1),
  occurredAt: z.iso.datetime(),
  bookingId: z.string().min(1),
  patientName: z.string(),
  patientPhone: z.string(),
  hospitalName: z.string(),
};

export const bookingEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('booking.assigned'),
    ...base,
    vehicleNumber: z.string(),
    vehicleType: z.enum(['BLS', 'ALS']),
    driverName: z.string(),
    driverPhone: z.string(),
    etaMinutes: z.number().int().nullable(),
  }),
  z.object({
    type: z.literal('booking.completed'),
    ...base,
  }),
]);

export type BookingEvent = z.infer<typeof bookingEventSchema>;
export type BookingAssignedEvent = Extract<BookingEvent, { type: 'booking.assigned' }>;
export type BookingCompletedEvent = Extract<BookingEvent, { type: 'booking.completed' }>;

function common(booking: BookingView) {
  return {
    eventId: randomUUID(),
    occurredAt: new Date().toISOString(),
    bookingId: booking.id,
    patientName: booking.patientName,
    patientPhone: booking.patientPhone,
    hospitalName: booking.hospital.name,
  };
}

export function bookingAssignedEvent(booking: BookingView): BookingAssignedEvent {
  if (!booking.vehicle || !booking.driver) throw new Error('An assigned booking must have a vehicle and driver');
  return {
    type: 'booking.assigned',
    ...common(booking),
    vehicleNumber: booking.vehicle.registrationNumber,
    vehicleType: booking.vehicle.type,
    driverName: booking.driver.name,
    driverPhone: booking.driver.phone,
    etaMinutes: booking.etaMinutes,
  };
}

export function bookingCompletedEvent(booking: BookingView): BookingCompletedEvent {
  return { type: 'booking.completed', ...common(booking) };
}
