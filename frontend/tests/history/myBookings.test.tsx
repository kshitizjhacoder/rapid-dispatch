import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '@/routes/Routes';
import { useAuthStore } from '@/stores/auth.store';
import { assignedBooking, makeBooking } from '../fixtures';
import { jsonResponse, mockApi, renderWithProviders, signIn } from '../helpers';

afterEach(() => useAuthStore.getState().logout());

const bookings = [assignedBooking(), makeBooking({ id: 'b0000000-0000-0000-0000-000000000041', status: 'completed', patientName: 'Arjun Nair' })];

describe('My bookings', () => {
  it('lists the user’s bookings and filters through the API', async () => {
    const { calls } = mockApi({
      'GET /bookings': (url) =>
        jsonResponse(200, { data: bookings, page: Number(url.searchParams.get('page') ?? 1), limit: 10, total: 25, totalPages: 3 }),
    });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/my-bookings' });

    expect((await screen.findAllByText('Arjun Nair')).length).toBeGreaterThan(0);
    expect(screen.getByText('1–10 of 25')).toBeInTheDocument();
    expect(calls.at(-1)!.url.search).toBe('?page=1&limit=10&sort=recent');

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'In progress');
    await waitFor(() =>
      expect(calls.at(-1)!.url.searchParams.get('status')).toBe('requested,assigned,en_route,at_pickup,to_hospital'),
    );

    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'High');
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get('priority')).toBe('urgent'));

    await userEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get('page')).toBe('2'));
    // Changing a filter goes back to page 1.
    await userEvent.selectOptions(screen.getByLabelText('Priority'), 'All priorities');
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get('page')).toBe('1'));
  });

  it('has no search box for users (only admins search by vehicle or driver)', async () => {
    mockApi({ 'GET /bookings': () => jsonResponse(200, { data: bookings, page: 1, limit: 10, total: 2, totalPages: 1 }) });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/my-bookings' });
    await screen.findAllByText('Arjun Nair');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('points a new user to the booking form', async () => {
    mockApi({ 'GET /bookings': () => jsonResponse(200, { data: [], page: 1, limit: 10, total: 0, totalPages: 0 }) });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/my-bookings' });
    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Book an ambulance' })).toHaveAttribute('href', '/book');
  });

  it('links each booking to its detail page', async () => {
    mockApi({ 'GET /bookings': () => jsonResponse(200, { data: bookings, page: 1, limit: 10, total: 2, totalPages: 1 }) });
    signIn();
    renderWithProviders(<AppRoutes />, { route: '/my-bookings' });
    const link = await screen.findByRole('link', { name: '#000041' });
    expect(link).toHaveAttribute('href', '/bookings/b0000000-0000-0000-0000-000000000041');
  });
});
