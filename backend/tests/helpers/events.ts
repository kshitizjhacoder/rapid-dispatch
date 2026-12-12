import type { BookingAssignedEvent, BookingCompletedEvent } from '../../src/queue';

export function assignedEvent(overrides: Partial<BookingAssignedEvent> = {}): BookingAssignedEvent {
  return {
    type: 'booking.assigned',
    eventId: 'evt-1',
    occurredAt: '2026-12-12T10:00:00.000Z',
    bookingId: 'b0000000-0000-0000-0000-000000000061',
    patientName: 'Asha Rao',
    patientPhone: '+919876543200',
    hospitalName: 'CareWell Hospital',
    vehicleNumber: 'TS09EA1041',
    vehicleType: 'ALS',
    driverName: 'Anil Kumar',
    driverPhone: '+918000000041',
    etaMinutes: 7,
    ...overrides,
  };
}

export function completedEvent(overrides: Partial<BookingCompletedEvent> = {}): BookingCompletedEvent {
  return {
    type: 'booking.completed',
    eventId: 'evt-2',
    occurredAt: '2026-12-12T10:30:00.000Z',
    bookingId: 'b0000000-0000-0000-0000-000000000061',
    patientName: 'Asha Rao',
    patientPhone: '+919876543200',
    hospitalName: 'CareWell Hospital',
    ...overrides,
  };
}
