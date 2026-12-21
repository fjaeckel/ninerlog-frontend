import type { QueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../stores/authStore';
import { LAST_REG_KEY, retainQuickLogQueueFor } from './quickLogQueue';

/**
 * Clears the previous account's cached server data and device-local data
 * whenever the signed-in account changes: sign-out, a forced sign-out, account
 * deletion, or a different account signing in.
 */
export function clearDataOnAccountChange(queryClient: QueryClient): () => void {
  return useAuthStore.subscribe((state, previous) => {
    const previousId = previous.user?.id ?? null;
    const currentId = state.user?.id ?? null;
    if (previousId === null || previousId === currentId) return;

    queryClient.clear();
    retainQuickLogQueueFor(currentId);
    try {
      localStorage.removeItem(LAST_REG_KEY);
    } catch {
      // storage unavailable
    }
  });
}
