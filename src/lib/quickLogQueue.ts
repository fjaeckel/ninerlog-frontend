import type { components } from '../api/schema';

type FlightSessionEvent = components['schemas']['FlightSessionEvent'];

interface QueuedEvent {
  userId: string;
  event: FlightSessionEvent;
}

// Offline queue for quick-log taps, stored with their true occurredAt and the
// account that recorded them, and replayed when the connection returns.
const STORAGE_KEY = 'ninerlog.quicklog.queue';

/** localStorage key holding the last aircraft registration picked on quick log. */
export const LAST_REG_KEY = 'ninerlog.quicklog.lastReg';

function isQueuedEvent(value: unknown): value is QueuedEvent {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as QueuedEvent).userId === 'string' &&
    typeof (value as QueuedEvent).event === 'object' &&
    (value as QueuedEvent).event !== null
  );
}

function readAll(): unknown[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(entries: QueuedEvent[]): void {
  try {
    if (entries.length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    }
  } catch {
    // Storage full/unavailable; drop.
  }
}

/** Entries as stored; untagged entries from older versions belong to `userId`. */
function readTagged(userId: string): QueuedEvent[] {
  return readAll().map((entry) =>
    isQueuedEvent(entry) ? entry : { userId, event: entry as FlightSessionEvent },
  );
}

/** Queued events recorded by `userId`, oldest first. */
export function loadQuickLogQueue(userId: string): FlightSessionEvent[] {
  return readTagged(userId)
    .filter((entry) => entry.userId === userId)
    .map((entry) => entry.event);
}

/** Replaces the queued events of `userId`; other accounts' entries are kept. */
export function saveQuickLogQueue(userId: string, queue: FlightSessionEvent[]): void {
  const others = readTagged(userId).filter((entry) => entry.userId !== userId);
  writeAll([...others, ...queue.map((event) => ({ userId, event }))]);
}

export function enqueueQuickLogEvent(userId: string, event: FlightSessionEvent): void {
  saveQuickLogQueue(userId, [...loadQuickLogQueue(userId), event]);
}

/** Drops every queued event not recorded by `userId`; `null` drops them all. */
export function retainQuickLogQueueFor(userId: string | null): void {
  const all = readAll();
  writeAll(userId === null ? [] : all.filter((e): e is QueuedEvent => isQueuedEvent(e) && e.userId === userId));
}
