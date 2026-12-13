import { describe, expect, it } from 'vitest';
import { extractApiCode, extractApiStatus } from '../../lib/errors';

describe('extractApiStatus', () => {
  it('reads the status the API client stamps onto error bodies', () => {
    expect(extractApiStatus({ error: 'This email is already in use', httpStatus: 409 })).toBe(409);
  });

  it('still reads a plain status and an axios-style response', () => {
    expect(extractApiStatus({ status: 400 })).toBe(400);
    expect(extractApiStatus({ response: { status: 404 } })).toBe(404);
  });

  it('returns undefined without a status', () => {
    expect(extractApiStatus({ error: 'boom' })).toBeUndefined();
    expect(extractApiStatus(null)).toBeUndefined();
  });
});

describe('extractApiCode', () => {
  it('reads the machine-readable code', () => {
    expect(extractApiCode({ error: 'Unknown home airport code', code: 'unknown_airport', httpStatus: 400 })).toBe(
      'unknown_airport',
    );
  });
});
