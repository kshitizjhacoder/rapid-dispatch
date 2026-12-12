import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '@/routes/Routes';
import { useAuthStore } from '@/stores/auth.store';
import { jsonResponse, mockApi, renderWithProviders, signIn, TEST_ADMIN, TEST_USER } from '../helpers';

const CHALLENGE = { message: 'OTP sent', phone: '+919876543200', expiresInSeconds: 300, resendAfterSeconds: 60, devOtp: '391118' };
const LOCATIONS = { data: [{ id: 6, name: 'Banjara Hills', address: 'Road 12', lat: 17.41, lng: 78.43 }] };

afterEach(() => useAuthStore.getState().logout());

async function typeCode(code: string) {
  await userEvent.click(screen.getByLabelText('Digit 1'));
  await userEvent.keyboard(code);
}

describe('sign in', () => {
  it('sends a code, shows the test-mode code, verifies and lands on the user home', async () => {
    const { calls } = mockApi({
      'POST /auth/login': () => jsonResponse(200, { otp: CHALLENGE }),
      'POST /auth/verify-otp': () =>
        jsonResponse(200, { token: 't1', tokenType: 'Bearer', expiresInSeconds: 3600, user: TEST_USER }),
    });
    renderWithProviders(<AppRoutes />, { route: '/login' });

    await userEvent.type(await screen.findByLabelText('Mobile number'), '98765 43200');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));

    expect(await screen.findByText('391118')).toBeInTheDocument();
    expect(calls[0]!.body).toEqual({ phone: '+919876543200' });

    await typeCode('391118');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));

    expect(await screen.findByRole('heading', { name: 'Book an ambulance' })).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBe('t1');
    expect(calls[1]!.body).toEqual({ phone: '+919876543200', code: '391118' });
  });

  it('sends an admin to the dispatch board', async () => {
    mockApi({
      'POST /auth/login': () => jsonResponse(200, { otp: { ...CHALLENGE, phone: '+919000000000' } }),
      'POST /auth/verify-otp': () =>
        jsonResponse(200, { token: 't2', tokenType: 'Bearer', expiresInSeconds: 3600, user: TEST_ADMIN }),
    });
    renderWithProviders(<AppRoutes />, { route: '/login' });
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9000000000');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByText('391118');
    await typeCode('391118');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByRole('heading', { name: 'Dispatch board' })).toBeInTheDocument();
  });

  it('rejects a bad number without calling the API', async () => {
    const { calls } = mockApi({});
    renderWithProviders(<AppRoutes />, { route: '/login' });
    await userEvent.type(await screen.findByLabelText('Mobile number'), '12345');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(screen.getByText('Enter a valid 10-digit Indian mobile number')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
  });

  it('offers sign-up when the number is not registered', async () => {
    mockApi({
      'POST /auth/login': () =>
        jsonResponse(404, { error: { code: 'USER_NOT_FOUND', message: 'No account found for this phone number.' } }),
    });
    renderWithProviders(<AppRoutes />, { route: '/login' });
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876500000');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('No account found for this phone number.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/signup');
  });

  it('shows the attempts left for a wrong code', async () => {
    mockApi({
      'POST /auth/login': () => jsonResponse(200, { otp: CHALLENGE }),
      'POST /auth/verify-otp': () =>
        jsonResponse(400, { error: { code: 'INVALID_OTP', message: 'Incorrect OTP. 4 attempt(s) left.', details: { attemptsLeft: 4 } } }),
    });
    renderWithProviders(<AppRoutes />, { route: '/login' });
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543200');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByText('391118');
    await typeCode('000000');
    await userEvent.click(screen.getByRole('button', { name: 'Verify and continue' }));
    expect(await screen.findByText('Incorrect OTP. 4 attempt(s) left.')).toBeInTheDocument();
    expect(useAuthStore.getState().token).toBeNull();
  });
});

describe('sign up', () => {
  it('validates locally, then shows server field errors', async () => {
    const { calls } = mockApi({
      'GET /locations': () => jsonResponse(200, LOCATIONS),
      'POST /auth/signup': () =>
        jsonResponse(409, {
          error: {
            code: 'USER_ALREADY_EXISTS',
            message: 'An account already exists. Please log in instead.',
            details: [{ field: 'email', message: 'This email is already registered' }],
          },
        }),
    });
    renderWithProviders(<AppRoutes />, { route: '/signup' });

    await userEvent.click(await screen.findByRole('button', { name: 'Create account and send code' }));
    expect(screen.getByText('Name must be at least 2 characters')).toBeInTheDocument();
    expect(screen.getByText('Select the area you live in')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0);

    await userEvent.type(screen.getByLabelText('Full name'), 'Priya Sharma');
    await userEvent.type(screen.getByLabelText('Email'), 'priya@example.com');
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543200');
    await userEvent.type(screen.getByLabelText('Address'), '12 Road No. 3');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Banjara Hills' })).toBeInTheDocument());
    await userEvent.selectOptions(screen.getByLabelText('Area'), 'Banjara Hills');
    await userEvent.click(screen.getByRole('button', { name: 'Create account and send code' }));

    expect(await screen.findByText('This email is already registered')).toBeInTheDocument();
    expect(within(screen.getByRole('alert')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      phone: '+919876543200',
      address: '12 Road No. 3',
      locationId: 6,
    });
  });
});

describe('route guards', () => {
  it('sends signed-out visitors to sign-in', async () => {
    mockApi({});
    renderWithProviders(<AppRoutes />, { route: '/admin' });
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('keeps a user out of admin pages', async () => {
    mockApi({});
    signIn(TEST_USER);
    renderWithProviders(<AppRoutes />, { route: '/admin/history' });
    expect(await screen.findByRole('heading', { name: 'Book an ambulance' })).toBeInTheDocument();
  });

  it('skips the sign-in page when already signed in', async () => {
    mockApi({});
    signIn(TEST_ADMIN);
    renderWithProviders(<AppRoutes />, { route: '/login' });
    expect(await screen.findByRole('heading', { name: 'Dispatch board' })).toBeInTheDocument();
  });
});
