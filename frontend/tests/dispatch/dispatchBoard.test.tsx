import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/routes/Routes';
import { useAuthStore } from '@/stores/auth.store';
import type { BookingDetail, Suggestion } from '@/types';
import { assignedBooking, makeBooking } from '../fixtures';
import { jsonResponse, mockApi, renderWithProviders, signIn, TEST_ADMIN } from '../helpers';

afterEach(() => useAuthStore.getState().logout());

const WAITING = makeBooking({ id: 'b0000000-0000-0000-0000-000000000061', patientName: 'Lakshmi Devi', priority: 'critical' });
const ON_TRIP = { ...assignedBooking(), id: 'b0000000-0000-0000-0000-000000000002', patientName: 'Mohammed Irfan' };

const suggestion = (n: number, alsFallback = false): Suggestion => ({
  vehicle: { id: `e0000000-0000-0000-0000-0000000000${n}`, registrationNumber: `TS09EA10${n}`, type: alsFallback ? 'BLS' : 'ALS', lat: 17.44, lng: 78.38 },
  driver: { id: `d${n}`, name: 'Sai Goud', phone: '+918000000050' },
  distanceKm: 3.2,
  etaMinutes: 8,
  alsFallback,
});

const FLEET = { data: [], summary: { total: 52, available: 10, busy: 40, breakdown: 2 } };
const SUMMARY = { date: '2026-12-12', timeZone: 'Asia/Kolkata', totalBookings: 7, byStatus: {}, averageMinutesRequestedToPickup: 11.6, bookingsReachedPickup: 4 };

function boardApi(extra: Record<string, Parameters<typeof mockApi>[0][string]> = {}, details: BookingDetail[] = [WAITING, ON_TRIP]) {
  const byId = new Map(details.map((b) => [b.id, b]));
  return mockApi({
    'GET /bookings': () => jsonResponse(200, { data: details, page: 1, limit: 100, total: details.length, totalPages: 1 }),
    'GET /bookings/:id': (url) => jsonResponse(200, byId.get(url.pathname.split('/').pop()!)),
    'GET /bookings/:id/suggestion': () => jsonResponse(200, { bookingId: WAITING.id, suggestion: suggestion(50) }),
    'GET /vehicles': () => jsonResponse(200, FLEET),
    'GET /summary/daily': () => jsonResponse(200, SUMMARY),
    ...extra,
  });
}

const panel = () => within(screen.getByRole('complementary', { name: 'Selected booking' }));

describe('Dispatch board', () => {
  it('shows the waiting count, fleet split, today’s numbers and the queue', async () => {
    boardApi();
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });

    const readout = within(await screen.findByRole('region', { name: 'Fleet status' }));
    await waitFor(() => expect(readout.getByText('40')).toBeInTheDocument());
    expect(readout.getByText('1')).toBeInTheDocument();
    expect(readout.getByText('Today: 7 bookings · 12 min average to pickup')).toBeInTheDocument();

    const queue = within(screen.getByRole('complementary', { name: 'Active bookings' }));
    expect(await queue.findByText('Lakshmi Devi')).toBeInTheDocument();
    expect(queue.getByText('Mohammed Irfan')).toBeInTheDocument();
  });

  it('selects the most urgent waiting booking and assigns the confirmed ambulance', async () => {
    const { calls } = boardApi({ 'POST /bookings/:id/assign': () => jsonResponse(200, ON_TRIP) });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });

    expect(await panel().findByText('Nearest ALS (critical needs ALS)')).toBeInTheDocument();
    await userEvent.click(panel().getByRole('button', { name: 'Confirm TS09EA1050' }));

    expect(await panel().findByText('Ambulance assigned')).toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.url.pathname).toBe(`/bookings/${WAITING.id}/assign`);
    expect(post.body).toEqual({ vehicleId: 'e0000000-0000-0000-0000-000000000050' });
  });

  it('when another dispatcher takes the ambulance first, offers the next nearest at once', async () => {
    let taken = false;
    boardApi({
      // After the conflict the server's own suggestion is the next nearest too.
      'GET /bookings/:id/suggestion': () => jsonResponse(200, { bookingId: WAITING.id, suggestion: suggestion(taken ? 47 : 50) }),
      'POST /bookings/:id/assign': () => (taken = true) &&
        jsonResponse(409, {
          error: {
            code: 'VEHICLE_UNAVAILABLE',
            message: 'That ambulance is no longer available. Please choose another.',
            details: { vehicleId: 'e0000000-0000-0000-0000-000000000050', suggestion: suggestion(47) },
          },
        }),
    });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });

    await userEvent.click(await panel().findByRole('button', { name: 'Confirm TS09EA1050' }));
    expect(await panel().findByText('That ambulance was just taken')).toBeInTheDocument();
    expect(panel().getByText(/Next nearest: TS09EA1047, 8 min/)).toBeInTheDocument();
    expect(panel().getByRole('button', { name: 'Confirm TS09EA1047' })).toBeInTheDocument();
  });

  it('says so when a critical booking has to fall back to BLS', async () => {
    boardApi({ 'GET /bookings/:id/suggestion': () => jsonResponse(200, { bookingId: WAITING.id, suggestion: suggestion(42, true) }) });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });
    expect(await panel().findByText('Nearest BLS: no ALS is free right now')).toBeInTheDocument();
  });

  it('shows when no ambulance is free', async () => {
    boardApi({ 'GET /bookings/:id/suggestion': () => jsonResponse(200, { bookingId: WAITING.id, suggestion: null }) });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });
    expect(await panel().findByText('No ambulance available')).toBeInTheDocument();
  });

  it('moves a trip to its next status from the panel', async () => {
    const { calls } = boardApi({ 'PATCH /bookings/:id/status': () => jsonResponse(200, ON_TRIP) });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });
    await userEvent.click(await screen.findByRole('button', { name: /Mohammed Irfan/ }));

    await userEvent.click(await panel().findByRole('button', { name: 'Mark at pickup' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')).toBeDefined());
    const patch = calls.find((c) => c.method === 'PATCH')!;
    expect(patch.url.pathname).toBe(`/bookings/${ON_TRIP.id}/status`);
    expect(patch.body).toEqual({ status: 'at_pickup' });
    expect(await panel().findByText(/moved to "At pickup"/)).toBeInTheDocument();
  });

  it('shows the API’s reason when a status change is refused', async () => {
    boardApi({
      'PATCH /bookings/:id/status': () =>
        jsonResponse(409, { error: { code: 'INVALID_TRANSITION', message: 'Cannot move from en_route to cancelled' } }),
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin' });
    await userEvent.click(await screen.findByRole('button', { name: /Mohammed Irfan/ }));
    await userEvent.click(await panel().findByRole('button', { name: 'Cancel booking' }));
    expect(await panel().findByText('Cannot move from en_route to cancelled')).toBeInTheDocument();
  });
});
