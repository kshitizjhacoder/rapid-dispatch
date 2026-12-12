import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '@/routes/Routes';
import { useAuthStore } from '@/stores/auth.store';
import type { BookingDetail } from '@/types';
import { assignedBooking, HOSPITALS, LOCATIONS, makeBooking } from '../fixtures';
import { jsonResponse, mockApi, renderWithProviders, signIn } from '../helpers';

afterEach(() => useAuthStore.getState().logout());

const emptyPage = { data: [], page: 1, limit: 1, total: 0, totalPages: 0 };

describe('Book page', () => {
  it('prefills from the account, picks the nearest hospital, and books', async () => {
    let current: BookingDetail | null = null;
    const { calls } = mockApi({
      'GET /locations': () => jsonResponse(200, { data: LOCATIONS }),
      'GET /hospitals': () => jsonResponse(200, { data: HOSPITALS }),
      'GET /bookings': () => jsonResponse(200, current ? { ...emptyPage, data: [current], total: 1 } : emptyPage),
      'POST /bookings': () => {
        current = makeBooking({ priority: 'critical' });
        return jsonResponse(201, current);
      },
      'GET /bookings/:id': () => jsonResponse(200, current),
    });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/book' });

    expect(await screen.findByText('No trip in progress')).toBeInTheDocument();
    expect(screen.getByLabelText('Patient name')).toHaveValue('Priya Sharma');
    expect(screen.getByLabelText('Patient phone')).toHaveValue('+91 98765 43200');
    expect(screen.getByRole('button', { name: 'Banjara Hills' })).toHaveAttribute('aria-pressed', 'true');
    // Banjara Hills is closer to Somajiguda than to Madhapur.
    await waitFor(() => expect(screen.getByLabelText('Hospital')).toHaveValue('2'));

    await userEvent.click(screen.getByRole('button', { name: /^Critical/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Request ambulance' }));

    expect(await screen.findByRole('heading', { name: 'Finding the nearest ambulance' })).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      patientName: 'Priya Sharma',
      patientPhone: '+919876543200',
      pickup: { locationId: 6 },
      hospitalId: 2,
      priority: 'critical',
    });
  });

  it('checks the form before sending', async () => {
    const { calls } = mockApi({
      'GET /locations': () => jsonResponse(200, { data: LOCATIONS }),
      'GET /hospitals': () => jsonResponse(200, { data: HOSPITALS }),
      'GET /bookings': () => jsonResponse(200, emptyPage),
    });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/book' });
    const phone = await screen.findByLabelText('Patient phone');
    await userEvent.clear(phone);
    await userEvent.type(phone, '123');
    await userEvent.click(screen.getByRole('button', { name: 'Request ambulance' }));
    expect(screen.getByText('Enter a valid 10-digit Indian mobile number')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('lets the user cancel while no ambulance is assigned', async () => {
    let current = makeBooking();
    const { calls } = mockApi({
      'GET /locations': () => jsonResponse(200, { data: LOCATIONS }),
      'GET /hospitals': () => jsonResponse(200, { data: HOSPITALS }),
      'GET /bookings': () => jsonResponse(200, { ...emptyPage, data: [current], total: 1 }),
      'GET /bookings/:id': () => jsonResponse(200, current),
      'PATCH /bookings/:id/status': () => {
        current = makeBooking({ status: 'cancelled' });
        return jsonResponse(200, current);
      },
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/book' });

    await userEvent.click(await screen.findByRole('button', { name: 'Cancel request' }));
    expect(await screen.findByRole('heading', { name: 'Booking cancelled' })).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ status: 'cancelled' });
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument();
  });

  it('shows the ambulance, driver, countdown and map links once assigned', async () => {
    const booking = assignedBooking();
    mockApi({
      'GET /locations': () => jsonResponse(200, { data: LOCATIONS }),
      'GET /hospitals': () => jsonResponse(200, { data: HOSPITALS }),
      'GET /bookings': () => jsonResponse(200, { ...emptyPage, data: [booking], total: 1 }),
      'GET /bookings/:id': () => jsonResponse(200, booking),
    });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/book' });

    expect(await screen.findByRole('heading', { name: 'Ambulance on the way' })).toBeInTheDocument();
    expect(screen.getByText('TS09EA1044 · ALS')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+91 80000 00044' })).toHaveAttribute('href', 'tel:+918000000044');
    expect(screen.getByText('4 min')).toBeInTheDocument(); // 6 min ETA, assigned 2 min ago
    expect(screen.getByRole('link', { name: /Ambulance in Google Maps/ })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=17.42,78.44',
    );
    expect(screen.queryByRole('button', { name: 'Cancel request' })).not.toBeInTheDocument();
  });
});
