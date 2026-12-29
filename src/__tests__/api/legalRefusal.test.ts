import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { announceLegalRefusal, LEGAL_ACCEPTANCE_REQUIRED_EVENT } from '../../api/client';

const answer = (status: number, body: unknown) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

describe('announceLegalRefusal', () => {
  const heard = vi.fn();
  beforeEach(() => window.addEventListener(LEGAL_ACCEPTANCE_REQUIRED_EVENT, heard));
  afterEach(() => {
    window.removeEventListener(LEGAL_ACCEPTANCE_REQUIRED_EVENT, heard);
    heard.mockReset();
  });

  it('announces a missing acceptance and leaves the body readable', async () => {
    const response = answer(403, { code: 'legal_acceptance_required', error: 'Accept' });
    await announceLegalRefusal(response);
    expect(heard).toHaveBeenCalledTimes(1);
    await expect(response.json()).resolves.toMatchObject({ error: 'Accept' });
  });

  it.each([
    [403, { code: 'forbidden' }],
    [403, 'no JSON'],
    [403, null],
    [500, { code: 'legal_acceptance_required' }],
  ])('stays silent on %i %j', async (status, body) => {
    await announceLegalRefusal(answer(status, body));
    expect(heard).not.toHaveBeenCalled();
  });
});
