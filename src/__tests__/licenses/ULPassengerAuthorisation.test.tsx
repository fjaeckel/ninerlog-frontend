import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import LicenseCard from '../../components/licenses/LicenseCard';
import type { License } from '../../stores/licenseStore';

const license: License = {
  id: 'lic-ul',
  userId: 'u1',
  regulatoryAuthority: 'DULV',
  licenseType: 'UL',
  licenseNumber: 'UL-1',
  issueDate: '2020-01-01',
  issuingAuthority: 'DULV',
  requiresSeparateLogbook: false,
  createdAt: '2020-01-01T00:00:00Z',
  updatedAt: '2020-01-01T00:00:00Z',
};

const auth = (id: string) => ({
  id, licenseId: 'lic-ul', kind: 'UL_PASSENGER_AUTH',
  createdAt: '2024-01-01T00:00:00Z', updatedAt: '2024-01-01T00:00:00Z',
});

let privileges: Record<string, unknown>[] = [];
let ratings: Record<string, unknown>[] = [];
let failCreate = false;
let privilegeReads = 0;
const created: unknown[] = [];

const server = setupServer(
  http.get('*/licenses/lic-ul/ratings', () => HttpResponse.json(ratings)),
  http.get('*/licenses/lic-ul/privileges', () => {
    privilegeReads += 1;
    return HttpResponse.json(privileges);
  }),
  http.post('*/licenses/lic-ul/privileges', async ({ request }) => {
    if (failCreate) return HttpResponse.json({ error: 'nope' }, { status: 500 });
    const body = (await request.json()) as Record<string, unknown>;
    created.push(body);
    privileges = [{ ...auth('p-new'), ...body }];
    return HttpResponse.json(privileges[0], { status: 201 });
  }),
  http.delete('*/licenses/lic-ul/privileges/:id', ({ params }) => {
    privileges = privileges.filter((p) => p.id !== params.id);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get('*', () => HttpResponse.json([])),
);

beforeAll(() => server.listen({ onUnhandledFrame: 'bypass' }));
afterAll(() => server.close());
beforeEach(() => {
  privileges = [];
  ratings = [{ id: 'r1', licenseId: 'lic-ul', classType: 'ULTRALIGHT', ulKind: 'THREE_AXIS', issueDate: '2020-01-01' }];
  failCreate = false;
  privilegeReads = 0;
  created.length = 0;
});

const renderCard = (over: Partial<License> = {}) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LicenseCard license={{ ...license, ...over }} onEdit={vi.fn()} onDelete={vi.fn()} />
    </QueryClientProvider>,
  );

describe('UL passenger authorisation', () => {
  it('records the authorisation with its date', async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Record' }));
    await user.type(screen.getByLabelText('Issued on (optional)'), '2022-05-01');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Held since/)).toBeInTheDocument();
    expect(created).toEqual([{ kind: 'UL_PASSENGER_AUTH', issuedOn: '2022-05-01' }]);
  });

  it('records the authorisation without a date', async () => {
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Record' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Recorded')).toBeInTheDocument();
    expect(created).toEqual([{ kind: 'UL_PASSENGER_AUTH' }]);
  });

  it('removes every recorded authorisation', async () => {
    privileges = [auth('a'), auth('b')];
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Remove passenger authorisation' }));
    expect(await screen.findByRole('button', { name: 'Record' })).toBeInTheDocument();
    expect(privileges).toEqual([]);
  });

  it('reports a failed save and keeps the form', async () => {
    failCreate = true;
    const user = userEvent.setup();
    renderCard();
    await user.click(await screen.findByRole('button', { name: 'Record' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('Issued on (optional)')).toBeInTheDocument();
  });

  it('is absent without an ultralight rating, but shown when already recorded', async () => {
    ratings = [];
    const { unmount } = renderCard();
    await waitFor(() => expect(privilegeReads).toBeGreaterThan(0));
    expect(screen.queryByTestId('ul-passenger-auth')).not.toBeInTheDocument();
    unmount();

    privileges = [auth('a')];
    renderCard();
    expect(await screen.findByTestId('ul-passenger-auth')).toBeInTheDocument();
  });

  it('is absent on a non-German licence and reads nothing', async () => {
    renderCard({ regulatoryAuthority: 'EASA' });
    expect(await screen.findByText('Ultralight')).toBeInTheDocument();
    expect(screen.queryByTestId('ul-passenger-auth')).not.toBeInTheDocument();
    expect(privilegeReads).toBe(0);
  });
});
