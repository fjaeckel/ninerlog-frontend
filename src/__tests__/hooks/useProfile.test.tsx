import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { ReactNode } from 'react';
import { useCurrentUser, useUpdateProfile } from '@/hooks/useProfile';
import { useAuthStore } from '@/stores/authStore';
import { API_BASE_URL } from '@/lib/config';
import type { User } from '@/types/api';

const STORED = {
  id: 'u1', email: 'pilot@example.com', name: 'Test Pilot', createdAt: '', updatedAt: '',
  timeDisplayFormat: 'hm', decimalSeparator: 'comma', clockFormat: '24h', dateFormat: 'DD.MM.YYYY',
  logbookTerms: 'localized', preferredLocale: 'en', recencyPerModel: true, recencyPerRegistration: false,
  flightListColumnMode: 'auto', flightListColumns: [], defaultFlightTimeMethod: 'block', twoFactorEnabled: true,
} as User;

const SERVER_PROFILE = {
  ...STORED, name: 'Renamed Pilot', timeDisplayFormat: 'decimal', decimalSeparator: 'dot', clockFormat: '12h',
  dateFormat: 'YYYY-MM-DD', logbookTerms: 'english', preferredLocale: 'de', recencyPerModel: false,
  recencyPerRegistration: true, flightListColumnMode: 'custom', flightListColumns: ['ifrTime'],
  defaultFlightTimeMethod: 'manual', isAdmin: false,
};
const PREFERENCES = {
  name: 'Renamed Pilot', timeDisplayFormat: 'decimal', decimalSeparator: 'dot', clockFormat: '12h', dateFormat: 'YYYY-MM-DD',
  logbookTerms: 'english', preferredLocale: 'de', recencyPerModel: false, recencyPerRegistration: true,
  flightListColumnMode: 'custom', flightListColumns: ['ifrTime'], defaultFlightTimeMethod: 'manual',
};

const url = (path: string) => new URL(`${API_BASE_URL}${path}`, globalThis.location?.origin ?? 'http://localhost').toString();
const server = setupServer();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
);

beforeAll(() => server.listen());
afterAll(() => server.close());
beforeEach(() => useAuthStore.getState().setAuth(STORED, 'access-1', 'refresh-1', 900));
afterEach(() => { server.resetHandlers(); useAuthStore.getState().clearAuth(); });

describe('profile preferences reach the auth store', () => {
  it('GET /users/me copies every display preference', async () => {
    server.use(http.get(url('/users/me'), () => HttpResponse.json(SERVER_PROFILE)));
    renderHook(() => useCurrentUser(), { wrapper });
    await waitFor(() => expect(useAuthStore.getState().user).toMatchObject(PREFERENCES));
    expect(useAuthStore.getState().user?.twoFactorEnabled).toBe(true);
  });

  it('PATCH /users/me copies every display preference', async () => {
    server.use(http.patch(url('/users/me'), () => HttpResponse.json(SERVER_PROFILE)));
    const { result } = renderHook(() => useUpdateProfile(), { wrapper });
    await act(() => result.current.mutateAsync({ decimalSeparator: 'dot' }));
    expect(useAuthStore.getState().user).toMatchObject(PREFERENCES);
  });

  it('keeps stored fields the response leaves out', async () => {
    const partial: Record<string, unknown> = { ...SERVER_PROFILE };
    delete partial.twoFactorEnabled;
    server.use(http.get(url('/users/me'), () => HttpResponse.json(partial)));
    renderHook(() => useCurrentUser(), { wrapper });
    await waitFor(() => expect(useAuthStore.getState().user?.decimalSeparator).toBe('dot'));
    expect(useAuthStore.getState().user?.twoFactorEnabled).toBe(true);
  });
});
