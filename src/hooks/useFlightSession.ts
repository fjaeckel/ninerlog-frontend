import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, LEGAL_ACCEPTANCE_REQUIRED } from '../api/client';
import { useAuthStore } from '../stores/authStore';
import type { components } from '../api/schema';
import { extractApiCode } from '../lib/errors';
import {
  loadQuickLogQueue,
  saveQuickLogQueue,
  enqueueQuickLogEvent,
} from '../lib/quickLogQueue';

type FlightSession = components['schemas']['FlightSession'];
type FlightSessionEvent = components['schemas']['FlightSessionEvent'];
type FlightSessionEventType = FlightSessionEvent['type'];

export type { FlightSession, FlightSessionEvent, FlightSessionEventType };

export interface RecordEventResult {
  session: FlightSession | null;
  /** True when the tap is kept on the device and sent later */
  queued: boolean;
}

/** Error carrying the API's message for a rejected (4xx) event */
export class FlightSessionEventError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FlightSessionEventError';
  }
}

export const useCurrentFlightSession = () => {
  return useQuery({
    queryKey: ['flightSession'],
    queryFn: async (): Promise<FlightSession | null> => {
      const { data, error, response } = await apiClient.GET('/flight-sessions/current');
      if (response?.status === 404) return null; // no open session
      if (error) throw error;
      return data ?? null;
    },
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
};

export const useRecordFlightSessionEvent = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (event: FlightSessionEvent): Promise<RecordEventResult> => {
      // Tap instant, stamped client-side.
      const stamped: FlightSessionEvent = {
        occurredAt: new Date().toISOString(),
        ...event,
      };

      const queue = (): RecordEventResult | null => {
        const userId = useAuthStore.getState().user?.id;
        if (!userId) return null;
        enqueueQuickLogEvent(userId, stamped);
        return { session: null, queued: true };
      };

      let result: { data?: FlightSession; error?: unknown };
      try {
        result = await apiClient.POST('/flight-sessions/current/events', {
          body: stamped,
        });
      } catch (err) {
        // Network failure: queue for later replay under the recording account.
        const queued = queue();
        if (!queued) throw err;
        return queued;
      }
      if (extractApiCode(result.error) === LEGAL_ACCEPTANCE_REQUIRED) {
        const queued = queue();
        if (queued) return queued;
      }
      if (result.error) {
        const message =
          (result.error as { error?: string })?.error ?? 'Failed to record event';
        throw new FlightSessionEventError(message);
      }
      return { session: result.data ?? null, queued: false };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['flightSession'] });
      // Completion creates a flight.
      if (data.session?.status === 'completed') {
        queryClient.invalidateQueries({ queryKey: ['flights'] });
      }
    },
  });
};

export const useDiscardFlightSession = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<void> => {
      const { error, response } = await apiClient.DELETE('/flight-sessions/current');
      if (error && response?.status !== 404) throw error;
    },
    onSuccess: () => {
      // Drop queued taps.
      const userId = useAuthStore.getState().user?.id;
      if (userId) saveQuickLogQueue(userId, []);
      queryClient.invalidateQueries({ queryKey: ['flightSession'] });
    },
  });
};

/**
 * Replays the signed-in account's offline-queued taps in order. Server-rejected
 * (4xx) events are dropped. Stops at the first network failure, or when a legal
 * document has to be accepted first, and keeps the remainder queued.
 */
export async function flushQuickLogQueue(): Promise<number> {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return 0;
  if (flushing?.userId !== userId) {
    const run = { userId, sent: sendQueue(userId) };
    flushing = run;
    void run.sent.finally(() => {
      if (flushing === run) flushing = null;
    });
  }
  return flushing.sent;
}

/** The replay in progress; callers join it, so no tap is sent twice. */
let flushing: { userId: string; sent: Promise<number> } | null = null;

async function sendQueue(userId: string): Promise<number> {
  const queue = loadQuickLogQueue(userId);
  if (queue.length === 0) return 0;

  let sent = 0;
  for (const event of queue) {
    try {
      const { error } = await apiClient.POST('/flight-sessions/current/events', { body: event });
      if (extractApiCode(error) === LEGAL_ACCEPTANCE_REQUIRED) break;
      sent++;
    } catch {
      break; // still offline
    }
  }
  // The session may have changed while sending.
  if (useAuthStore.getState().user?.id === userId) {
    // Read again: taps may have been added meanwhile.
    saveQuickLogQueue(userId, loadQuickLogQueue(userId).slice(sent));
  }
  return sent;
}

/**
 * Flushes the offline queue on mount, when the connection returns, and when
 * the app comes back to the foreground.
 */
export function useQuickLogQueueSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    const flush = async () => {
      const sent = await flushQuickLogQueue();
      if (sent > 0 && !cancelled) {
        queryClient.invalidateQueries({ queryKey: ['flightSession'] });
        queryClient.invalidateQueries({ queryKey: ['flights'] });
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void flush();
    };
    void flush();
    window.addEventListener('online', flush);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('online', flush);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [queryClient]);
}
