import { afterEach, describe, expect, it } from 'vitest';
import { ApiError, http } from '@/api/client';
import { useAuthStore } from '@/stores/auth.store';
import { jsonResponse, mockApi, signIn } from '../helpers';

afterEach(() => useAuthStore.getState().logout());

describe('api client', () => {
  it('sends the bearer token and JSON body', async () => {
    signIn();
    const { fetchMock } = mockApi({ 'POST /bookings': () => jsonResponse(201, { id: 'b1' }) });
    await expect(http.post('/bookings', { a: 1 })).resolves.toEqual({ id: 'b1' });
    const init = fetchMock.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-token');
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(init.body).toBe('{"a":1}');
  });

  it('joins array query values with commas and skips empty ones', async () => {
    const { calls } = mockApi({ 'GET /bookings': () => jsonResponse(200, { data: [] }) });
    await http.get('/bookings', { status: ['requested', 'assigned'], q: '', page: 2, priority: [] });
    expect(calls[0]!.url.search).toBe('?status=requested%2Cassigned&page=2');
  });

  it('turns an error body into ApiError with code, message and details', async () => {
    mockApi({
      'POST /bookings/:id/assign': () =>
        jsonResponse(409, { error: { code: 'VEHICLE_UNAVAILABLE', message: 'Taken', details: { vehicleId: 'v1' } } }),
    });
    const err = await http.post('/bookings/x/assign').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'VEHICLE_UNAVAILABLE', message: 'Taken', details: { vehicleId: 'v1' } });
  });

  it('signs the user out when the API says the token is no longer valid', async () => {
    signIn();
    mockApi({ 'GET /auth/me': () => jsonResponse(401, { error: { code: 'TOKEN_EXPIRED', message: 'Expired' } }) });
    await expect(http.get('/auth/me')).rejects.toMatchObject({ code: 'TOKEN_EXPIRED' });
    expect(useAuthStore.getState().token).toBeNull();
  });

  it('reports a network failure as NETWORK_ERROR', async () => {
    mockApi({});
    (globalThis.fetch as unknown as { mockRejectedValueOnce: (e: unknown) => void }).mockRejectedValueOnce(
      new TypeError('Failed to fetch'),
    );
    await expect(http.get('/health')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });

  it('copes with a non-JSON error body', async () => {
    mockApi({ 'GET /health': () => new Response('Bad gateway', { status: 502 }) });
    await expect(http.get('/health')).rejects.toMatchObject({ status: 502, code: 'HTTP_502' });
  });
});
