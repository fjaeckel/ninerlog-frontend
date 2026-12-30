import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LegalGate } from '../../components/legal/LegalGate';
import { apiClient, LEGAL_ACCEPTANCE_REQUIRED_EVENT } from '../../api/client';
import { enqueueQuickLogEvent, loadQuickLogQueue } from '../../lib/quickLogQueue';
import { useLegalHold } from '../../components/legal/legalHold';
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

function Held() {
  return <output>{useLegalHold() ? 'held' : 'free'}</output>;
}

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
          <Held />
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
      if (path === '/licenses' || path === '/credentials') return { data: [] };
      return { data: { mode: 'local' } };
    });
    vi.spyOn(apiClient, 'GET').mockImplementation(get as never);
    vi.spyOn(apiClient, 'POST').mockImplementation(post as never);
    useAuthStore.setState({ isAuthenticated: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    post.mockReset();
    localStorage.clear();
    useAuthStore.setState({ isAuthenticated: false, user: null });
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

  it('opens the app when the status takes too long, and still asks once it arrives', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let answer: (value: Answer) => void = vi.fn();
      get.mockImplementation((path: string) =>
        path === '/users/me/legal'
          ? new Promise<Answer>((resolve) => { answer = resolve; })
          : Promise.resolve({ data: text }),
      );
      renderGate();
      expect(screen.getByText('loader')).toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(3_000));
      expect(screen.getByLabelText('Remarks')).toBeInTheDocument();
      expect(screen.getByText('free')).toBeInTheDocument();

      act(() => answer({ data: first }));
      expect(await screen.findByRole('button', { name: /continue to my logbook/i })).toBeInTheDocument();
      expect(screen.getByText('held')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('clears a tick when another version takes effect', async () => {
    status = { data: update };
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('checkbox'));
    expect(screen.getByRole('checkbox')).toBeChecked();

    const [terms, privacy] = update.documents;
    status = { data: { ...update, documents: [{ ...terms, version: '2027-07-01' }, privacy] } };
    act(() => void window.dispatchEvent(new Event(LEGAL_ACCEPTANCE_REQUIRED_EVENT)));
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked());
  });

  it('sends waiting Quick Log taps after accepting', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as never });
    enqueueQuickLogEvent('u1', { type: 'takeoff', occurredAt: '2027-02-01T10:00:00Z' });
    status = { data: update };
    post.mockImplementation(async (path: string) => ({ data: path === '/users/me/legal' ? accepted : {} }));
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /continue to my logbook/i }));
    await waitFor(() => expect(loadQuickLogQueue('u1')).toHaveLength(0));
    expect(post).toHaveBeenCalledWith('/flight-sessions/current/events', expect.anything());
  });

  it('offers attached files and points out unsent taps after declining', async () => {
    useAuthStore.setState({ user: { id: 'u1' } as never });
    enqueueQuickLogEvent('u1', { type: 'takeoff', occurredAt: '2027-02-01T10:00:00Z' });
    status = { data: first };
    get.mockImplementation(async (path: string) => {
      if (path === '/users/me/legal') return status;
      if (path === '/licenses') return { data: [{ id: 'l1', regulatoryAuthority: 'EASA', licenseType: 'PPL(A)' }] };
      if (path === '/licenses/{licenseId}/files') return { data: [{ id: 'f1', filename: 'ppl.pdf', contentType: 'application/pdf' }] };
      if (path === '/credentials') return { data: [] };
      return { data: text };
    });
    const user = userEvent.setup();
    renderGate();
    await user.click(await screen.findByRole('button', { name: /i don't accept/i }));
    expect(await screen.findByRole('button', { name: /download ppl\.pdf/i })).toBeEnabled();
    expect(screen.getByText(/1 quick log entry on this device has not been sent/i)).toBeInTheDocument();
  });
});
