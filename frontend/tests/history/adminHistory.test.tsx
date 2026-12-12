import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '@/routes/Routes';
import { useAuthStore } from '@/stores/auth.store';
import { assignedBooking, makeBooking } from '../fixtures';
import { jsonResponse, mockApi, renderWithProviders, signIn, TEST_ADMIN } from '../helpers';

afterEach(() => useAuthStore.getState().logout());

const trip = { ...assignedBooking(), requestedBy: { id: 'u2', name: 'Kavya Menon' } };

describe('Admin booking history', () => {
  it('searches by vehicle number or driver name and highlights the match', async () => {
    const { calls } = mockApi({
      'GET /bookings': (url) => {
        const q = url.searchParams.get('q');
        const data = !q || 'TS09EA1044 Ravi Kumar'.toLowerCase().includes(q.toLowerCase()) ? [trip] : [];
        return jsonResponse(200, { data, page: 1, limit: 10, total: data.length, totalPages: data.length ? 1 : 0 });
      },
    });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin/history' });

    expect((await screen.findAllByText('Kavya Menon')).length).toBeGreaterThan(0); // requester column
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'ravi');
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get('q')).toBe('ravi'));
    expect((await screen.findAllByText('Ravi', { selector: 'mark' })).length).toBeGreaterThan(0);

    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search' }));
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'zzz');
    expect(await screen.findByText('No bookings match “zzz”')).toBeInTheDocument();
  });

  it('waits for typing to pause before searching', async () => {
    const { calls } = mockApi({
      'GET /bookings': () => jsonResponse(200, { data: [makeBooking()], page: 1, limit: 10, total: 1, totalPages: 1 }),
    });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin/history' });
    await screen.findAllByText('Priya Sharma');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'TS09EA10');
    await waitFor(() => expect(calls.at(-1)!.url.searchParams.get('q')).toBe('TS09EA10'));
    // One request for the page, one for the settled search; none per keystroke.
    expect(calls.filter((c) => c.url.searchParams.has('q'))).toHaveLength(1);
  });

  it('restores search and filters from the URL', async () => {
    const { calls } = mockApi({
      'GET /bookings': () => jsonResponse(200, { data: [trip], page: 2, limit: 10, total: 15, totalPages: 2 }),
    });
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/admin/history?q=1044&status=completed&priority=critical&page=2' });
    await screen.findAllByText('Kavya Menon');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('1044');
    expect(calls[0]!.url.search).toBe('?status=completed&priority=critical&q=1044&page=2&limit=10&sort=recent');
    expect(screen.getByText('11–15 of 15')).toBeInTheDocument();
  });
});
