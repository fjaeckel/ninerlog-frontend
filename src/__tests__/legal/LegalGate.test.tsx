import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LegalGate } from '../../components/legal/LegalGate';
import { apiClient, LEGAL_ACCEPTANCE_REQUIRED_EVENT } from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import type { LegalStatus } from '../../hooks/useLegal';

const accepted: LegalStatus = {
  acceptanceRequired: false,
  documents: [
    { type: 'terms', version: '2027-06-01', accepted: true },
    { type: 'privacy', version: '2027-01-31', accepted: true },
  ],
};
const first: LegalStatus = {
  acceptanceRequired: true,
  documents: accepted.documents.map((d) => ({ ...d, accepted: false })),
};
const update: LegalStatus = {
  acceptanceRequired: true,
  documents: [
    { type: 'terms', version: '2027-06-01', accepted: false, previousVersion: '2027-01-31' },
    accepted.documents[1],
  ],
};

const text = {
  type: 'terms',
  version: '2027-06-01',
  language: 'en',
  title: 'Terms',
  markdown: '# Terms\n\nThe whole text.',
  versions: ['2027-01-31', '2027-06-01'],
};
const diff = {
  type: 'terms',
  from: '2027-01-31',
  to: '2027-06-01',
  language: 'en',
  changes: [
    {
      kind: 'changed',
      section: 'The service',
      segments: [
        { kind: 'equal', text: 'Export every' },
        { kind: 'removed', text: ' year.' },
        { kind: 'added', text: ' month.' },
      ],
    },
  ],
};

type Answer = { data?: unknown; error?: unknown };
let status: Answer;
const get = vi.fn();
const post = vi.fn();

function renderGate() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <LegalGate loader={<p>loader</p>}>
          <label>
            Remarks
            <input />
          </label>
        </LegalGate>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LegalGate', () => {
  beforeEach(() => {
    status = { data: accepted };
    get.mockImplementation(async (path: string) => {
      if (path === '/users/me/legal') return status;
      if (path === '/legal/{documentType}') return { data: text };
      if (path === '/legal/{documentType}/changes') return { data: diff };
      return { data: { mode: 'local' } };
    });
    vi.spyOn(apiClient, 'GET').mockImplementation(get as never);
    vi.spyOn(apiClient, 'POST').mockImplementation(post as never);
    useAuthStore.setState({ isAuthenticated: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    post.mockReset();
    useAuthStore.setState({ isAuthenticated: false });
  });

  it('shows the app when everything is accepted', async () => {
    renderGate();
    expect(screen.getByText('loader')).toBeInTheDocument();
    expect(await screen.findByLabelText('Remarks')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /continue to my logbook/i })).not.toBeInTheDocument();
  });

  it('shows the app when the status cannot be read, as with an older API', async () => {
    status = { error: { error: 'not found', httpStatus: 404 } };
    renderGate();
    expect(await screen.findByLabelText('Remarks')).toBeInTheDocument();
  });

  it('does not ask an anonymous visitor', () => {
    useAuthStore.setState({ isAuthenticated: false });
    renderGate();
    expect(screen.getByLabelText('Remarks')).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('holds the app back until every box is ticked, with nothing ticked in advance', async () => {
    status = { data: first };
    post.mockResolvedValue({ data: accepted });
    const user = userEvent.setup();
    renderGate();

    const submit = await screen.findByRole('button', { name: /continue to my logbook/i });
    expect(screen.queryByLabelText('Remarks')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('The whole text.')).toHaveLength(2));

    const boxes = screen.getAllByRole('checkbox');
    boxes.forEach((box) => expect(box).not.toBeChecked());
    await user.click(boxes[0]);
    await user.click(submit);
    expect(screen.getByText(/please confirm that you have read the privacy policy/i)).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.click(boxes[1]);
    await user.click(submit);
    expect(post).toHaveBeenCalledWith('/users/me/legal', {
      body: {
        documents: [
          { type: 'terms', version: '2027-06-01' },
          { type: 'privacy', version: '2027-01-31' },
        ],
      },
    });
    expect(await screen.findByLabelText('Remarks')).toBeInTheDocument();
  });

  it('shows only the changes of a new version, with the full text on request', async () => {
    status = { data: update };
    const user = userEvent.setup();
    renderGate();

    expect(await screen.findByText('month.', { selector: 'ins' })).toBeInTheDocument();
    expect(screen.getByText('year.', { selector: 'del' })).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.queryByText('The whole text.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /show the full text/i }));
    expect(await screen.findByText('The whole text.')).toBeInTheDocument();
  });

  it('leaves only the exports, sign-out and deletion after declining', async () => {
    status = { data: first };
    const user = userEvent.setup();
    renderGate();

    await user.click(await screen.findByRole('button', { name: /i don't accept/i }));
    expect(screen.getByRole('heading', { name: /can't use this service without accepting/i })).toHaveFocus();
    expect(screen.getByText(/still open: terms of service, privacy policy/i)).toBeInTheDocument();
    for (const name of [/download csv/i, /download json/i, /download pdf/i, /log ?out|sign out/i, /delete account/i]) {
      expect(screen.getByRole('button', { name })).toBeEnabled();
    }
    expect(screen.queryByRole('link', { name: /import/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Remarks')).not.toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /review and accept/i }));
    expect(screen.getByRole('button', { name: /continue to my logbook/i })).toBeInTheDocument();
  });

  it('keeps what was typed when a new version takes effect while the app is open', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ data: accepted });
    renderGate();
    await user.type(await screen.findByLabelText('Remarks'), 'crosswind');

    status = { data: update };
    act(() => void window.dispatchEvent(new Event(LEGAL_ACCEPTANCE_REQUIRED_EVENT)));
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /continue to my logbook/i }));

    await waitFor(() => expect(screen.queryByRole('checkbox')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Remarks')).toHaveValue('crosswind');
  });
});
