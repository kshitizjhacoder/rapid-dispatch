import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { useAuthStore } from '@/stores/auth.store';
import type { User } from '@/types';

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>;

/** Replaces fetch; each call is routed to the first matching "METHOD /path" handler. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: { method: string; url: URL; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? 'GET';
    calls.push({ method, url, body: init.body ? JSON.parse(String(init.body)) : undefined });
    const key = `${method} ${url.pathname}`;
    const match = Object.entries(routes).find(([pattern]) => {
      const re = new RegExp(`^${pattern.replace(/:[^/]+/g, '[^/]+')}$`);
      return re.test(key);
    });
    if (!match) return jsonResponse(404, { error: { code: 'ROUTE_NOT_FOUND', message: `No mock for ${key}` } });
    return match[1](url, init);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

export const TEST_USER: User = {
  id: 'a0000000-0000-0000-0000-000000000101',
  name: 'Priya Sharma',
  email: 'priya@example.com',
  phone: '+919876543200',
  address: '12 Road No. 3',
  locationId: 6,
  role: 'user',
  phoneVerifiedAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

export const TEST_ADMIN: User = { ...TEST_USER, id: 'a0000000-0000-0000-0000-000000000001', name: 'Dispatch Admin', role: 'admin', phone: '+919000000000' };

export function signIn(user: User = TEST_USER) {
  useAuthStore.getState().setSession({ token: 'test-token', tokenType: 'Bearer', expiresInSeconds: 3600, user });
}

export function renderWithProviders(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  };
}
