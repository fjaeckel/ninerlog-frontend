import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiClient } from '../../api/client';
import { flushQuickLogQueue } from '../../hooks/useFlightSession';
import { enqueueQuickLogEvent, loadQuickLogQueue } from '../../lib/quickLogQueue';
import { useAuthStore } from '../../stores/authStore';

describe('flushQuickLogQueue', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.setState({ user: { id: 'u1' } as never, isAuthenticated: true });
    enqueueQuickLogEvent('u1', { type: 'takeoff', occurredAt: '2027-02-01T10:00:00Z' });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({ user: null, isAuthenticated: false });
  });

  it('keeps the taps while a legal document has to be accepted first', async () => {
    vi.spyOn(apiClient, 'POST').mockResolvedValue({ error: { code: 'legal_acceptance_required' } } as never);
    expect(await flushQuickLogQueue()).toBe(0);
    expect(loadQuickLogQueue('u1')).toHaveLength(1);
  });

  it('drops a tap the server rejects for good', async () => {
    vi.spyOn(apiClient, 'POST').mockResolvedValue({ error: { error: 'already airborne' } } as never);
    expect(await flushQuickLogQueue()).toBe(1);
    expect(loadQuickLogQueue('u1')).toHaveLength(0);
  });
});
