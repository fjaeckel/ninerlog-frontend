import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { clearDataOnAccountChange } from '../../lib/sessionCleanup';
import { enqueueQuickLogEvent, loadQuickLogQueue, LAST_REG_KEY } from '../../lib/quickLogQueue';
import { useAuthStore } from '../../stores/authStore';

const pilotA = { id: 'a', email: 'a@example.com', name: 'A' } as never;
const pilotB = { id: 'b', email: 'b@example.com', name: 'B' } as never;
const tap = { type: 'takeoff' as const, occurredAt: '2026-01-01T10:00:00Z' };

let queryClient: QueryClient;
let stop: () => void;

beforeEach(() => {
  localStorage.clear();
  useAuthStore.getState().clearAuth();
  queryClient = new QueryClient();
  stop = clearDataOnAccountChange(queryClient);
  useAuthStore.getState().setAuth(pilotA, 'access', 'refresh', 900);
  queryClient.setQueryData(['flights'], [{ id: 'f1' }]);
  enqueueQuickLogEvent('a', tap);
  localStorage.setItem(LAST_REG_KEY, 'D-EABC');
});

afterEach(() => stop());

describe('clearDataOnAccountChange', () => {
  it('clears cached data and device-local data on sign-out', () => {
    useAuthStore.getState().clearAuth();
    expect(queryClient.getQueryData(['flights'])).toBeUndefined();
    expect(loadQuickLogQueue('a')).toEqual([]);
    expect(localStorage.getItem(LAST_REG_KEY)).toBeNull();
  });

  it('clears the previous account when another account signs in', () => {
    useAuthStore.getState().setAuth(pilotB, 'access-b', 'refresh-b', 900);
    expect(queryClient.getQueryData(['flights'])).toBeUndefined();
    expect(loadQuickLogQueue('a')).toEqual([]);
  });

  it('keeps everything while the same account stays signed in', () => {
    useAuthStore.getState().updateTokens('access-2', 'refresh-2', 900);
    useAuthStore.getState().updateUser({ name: 'A renamed' } as never);
    expect(queryClient.getQueryData(['flights'])).toEqual([{ id: 'f1' }]);
    expect(loadQuickLogQueue('a')).toHaveLength(1);
    expect(localStorage.getItem(LAST_REG_KEY)).toBe('D-EABC');
  });
});
