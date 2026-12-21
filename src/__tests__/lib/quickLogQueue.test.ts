import { beforeEach, describe, expect, it } from 'vitest';
import {
  enqueueQuickLogEvent,
  loadQuickLogQueue,
  retainQuickLogQueueFor,
  saveQuickLogQueue,
} from '../../lib/quickLogQueue';

const KEY = 'ninerlog.quicklog.queue';
const tap = (occurredAt: string) => ({ type: 'takeoff' as const, occurredAt });

beforeEach(() => localStorage.clear());

describe('quickLogQueue', () => {
  it('keeps each account to its own events', () => {
    enqueueQuickLogEvent('a', tap('2026-01-01T10:00:00Z'));
    enqueueQuickLogEvent('b', tap('2026-01-01T11:00:00Z'));
    enqueueQuickLogEvent('a', tap('2026-01-01T12:00:00Z'));

    expect(loadQuickLogQueue('a').map((e) => e.occurredAt)).toEqual([
      '2026-01-01T10:00:00Z',
      '2026-01-01T12:00:00Z',
    ]);
    expect(loadQuickLogQueue('b')).toHaveLength(1);
    expect(loadQuickLogQueue('c')).toEqual([]);
  });

  it('saving one account leaves the others in place', () => {
    enqueueQuickLogEvent('a', tap('2026-01-01T10:00:00Z'));
    enqueueQuickLogEvent('b', tap('2026-01-01T11:00:00Z'));
    saveQuickLogQueue('a', []);
    expect(loadQuickLogQueue('a')).toEqual([]);
    expect(loadQuickLogQueue('b')).toHaveLength(1);
  });

  it('retains only the given account, or nothing', () => {
    enqueueQuickLogEvent('a', tap('2026-01-01T10:00:00Z'));
    enqueueQuickLogEvent('b', tap('2026-01-01T11:00:00Z'));
    retainQuickLogQueueFor('b');
    expect(loadQuickLogQueue('a')).toEqual([]);
    expect(loadQuickLogQueue('b')).toHaveLength(1);
    retainQuickLogQueueFor(null);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('treats untagged entries from older versions as belonging to the reader', () => {
    localStorage.setItem(KEY, JSON.stringify([tap('2026-01-01T10:00:00Z')]));
    expect(loadQuickLogQueue('a')).toHaveLength(1);
    retainQuickLogQueueFor('a');
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
