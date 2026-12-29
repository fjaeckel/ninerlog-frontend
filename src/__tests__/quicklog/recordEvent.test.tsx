import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useRecordFlightSessionEvent } from '../../hooks/useFlightSession';
import { loadQuickLogQueue } from '../../lib/quickLogQueue';
import { useAuthStore } from '../../stores/authStore';

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

describe('useRecordFlightSessionEvent', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: { id: 'u1' } as never, isAuthenticated: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ user: null, isAuthenticated: false });
  });

  it('keeps a tap that is refused until a legal document is accepted', async () => {
    vi.spyOn(apiClient, 'POST').mockResolvedValue({ error: { code: 'legal_acceptance_required' } } as never);
    const { result } = renderHook(() => useRecordFlightSessionEvent(), { wrapper });
    await expect(result.current.mutateAsync({ type: 'takeoff' })).resolves.toEqual({ session: null, queued: true });
    expect(loadQuickLogQueue('u1')).toHaveLength(1);
  });

  it('reports any other refusal without keeping the tap', async () => {
    vi.spyOn(apiClient, 'POST').mockResolvedValue({ error: { error: 'already airborne' } } as never);
    const { result } = renderHook(() => useRecordFlightSessionEvent(), { wrapper });
    await expect(result.current.mutateAsync({ type: 'takeoff' })).rejects.toThrow('already airborne');
    expect(loadQuickLogQueue('u1')).toHaveLength(0);
  });
});
