import type { BookingDetail, Hospital, Location } from '@/types';

export const LOCATIONS: Location[] = [
  { id: 1, name: 'Gachibowli', address: 'Gachibowli', lat: 17.4401, lng: 78.3489 },
  { id: 4, name: 'Secunderabad', address: 'Secunderabad', lat: 17.4399, lng: 78.4983 },
  { id: 6, name: 'Banjara Hills', address: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
];

export const HOSPITALS: Hospital[] = [
  { id: 1, name: 'CareWell Hospital', address: 'Madhapur', lat: 17.4483, lng: 78.3915 },
  { id: 2, name: 'Lifeline Multispeciality', address: 'Somajiguda', lat: 17.4239, lng: 78.461 },
];

const CREATED = '2026-12-12T09:00:00.000Z';

export function makeBooking(overrides: Partial<BookingDetail> = {}): BookingDetail {
  return {
    id: 'b0000000-0000-0000-0000-000000000064',
    patientName: 'Priya Sharma',
    patientPhone: '+919876543200',
    pickup: { locationId: 6, address: 'Banjara Hills', lat: 17.4156, lng: 78.4347 },
    hospital: { id: 2, name: 'Lifeline Multispeciality', address: 'Somajiguda', lat: 17.4239, lng: 78.461 },
    priority: 'urgent',
    status: 'requested',
    vehicle: null,
    driver: null,
    requestedBy: { id: 'a0000000-0000-0000-0000-000000000101', name: 'Priya Sharma' },
    toPickupKm: null,
    toHospitalKm: null,
    etaMinutes: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    history: [{ fromStatus: null, toStatus: 'requested', changedAt: CREATED, changedBy: null }],
    ...overrides,
  };
}

export function assignedBooking(): BookingDetail {
  const assignedAt = new Date(Date.now() - 2 * 60_000).toISOString();
  return makeBooking({
    status: 'en_route',
    vehicle: { id: 'e0000000-0000-0000-0000-000000000044', registrationNumber: 'TS09EA1044', type: 'ALS', lat: 17.42, lng: 78.44 },
    driver: { id: 'd1', name: 'Ravi Kumar', phone: '+918000000044' },
    toPickupKm: 2.4,
    toHospitalKm: 3.1,
    etaMinutes: 6,
    history: [
      { fromStatus: null, toStatus: 'requested', changedAt: '2026-12-12T09:00:00.000Z', changedBy: null },
      { fromStatus: 'requested', toStatus: 'assigned', changedAt: assignedAt, changedBy: null },
      { fromStatus: 'assigned', toStatus: 'en_route', changedAt: assignedAt, changedBy: null },
    ],
  });
}
