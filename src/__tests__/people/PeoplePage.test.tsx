import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PeoplePage from '../../pages/people/PeoplePage';
import * as contactHooks from '../../hooks/useContacts';
import type { Contact } from '../../types/api';

vi.mock('../../hooks/useContacts');

const contacts: Contact[] = [
  {
    id: 'c1', userId: 'u1', name: 'Anna Meier', email: 'anna@example.com',
    phone: '+49 151 1234567', notes: 'CFI',
    createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
  },
  {
    id: 'c2', userId: 'u1', name: 'Jonas Weber', email: null, phone: null, notes: null,
    createdAt: '2025-02-01T00:00:00Z', updatedAt: '2025-02-01T00:00:00Z',
  },
];

const mutation = () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false });

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><PeoplePage /></BrowserRouter>
    </QueryClientProvider>
  );
};

describe('PeoplePage', () => {
  beforeEach(() => {
    vi.mocked(contactHooks.useContacts).mockReturnValue(
      { data: contacts, isLoading: false, error: null } as ReturnType<typeof contactHooks.useContacts>
    );
    vi.mocked(contactHooks.useCreateContact).mockReturnValue(
      mutation() as unknown as ReturnType<typeof contactHooks.useCreateContact>
    );
    vi.mocked(contactHooks.useUpdateContact).mockReturnValue(
      mutation() as unknown as ReturnType<typeof contactHooks.useUpdateContact>
    );
    vi.mocked(contactHooks.useDeleteContact).mockReturnValue(
      mutation() as unknown as ReturnType<typeof contactHooks.useDeleteContact>
    );
  });

  it('renders the people list', () => {
    renderPage();
    expect(screen.getByText('People')).toBeInTheDocument();
    expect(screen.getByText('Anna Meier')).toBeInTheDocument();
    expect(screen.getByText('Jonas Weber')).toBeInTheDocument();
    expect(screen.getByText('No contact details')).toBeInTheDocument();
  });

  it('filters the list by search text', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Search people'), 'anna');
    expect(screen.getByText('Anna Meier')).toBeInTheDocument();
    expect(screen.queryByText('Jonas Weber')).not.toBeInTheDocument();
  });

  it('opens the edit form pre-filled and saves via the update hook', async () => {
    const update = mutation();
    vi.mocked(contactHooks.useUpdateContact).mockReturnValue(
      update as unknown as ReturnType<typeof contactHooks.useUpdateContact>
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByLabelText('Edit Anna Meier'));
    expect(screen.getByLabelText(/Name/)).toHaveValue('Anna Meier');
    await user.clear(screen.getByLabelText(/Name/));
    await user.type(screen.getByLabelText(/Name/), 'Anna Meier-Huber');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(update.mutateAsync).toHaveBeenCalledWith({
      id: 'c1',
      data: { name: 'Anna Meier-Huber', email: 'anna@example.com', phone: '+49 151 1234567', notes: 'CFI' },
    });
  });

  it('asks for confirmation before deleting', async () => {
    const del = mutation();
    vi.mocked(contactHooks.useDeleteContact).mockReturnValue(
      del as unknown as ReturnType<typeof contactHooks.useDeleteContact>
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByLabelText('Delete Jonas Weber'));
    expect(del.mutateAsync).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete person' }));
    expect(del.mutateAsync).toHaveBeenCalledWith('c2');
  });

  it('shows the empty state when there are no contacts', () => {
    vi.mocked(contactHooks.useContacts).mockReturnValue(
      { data: [], isLoading: false, error: null } as unknown as ReturnType<typeof contactHooks.useContacts>
    );
    renderPage();
    expect(screen.getByText('No people yet')).toBeInTheDocument();
  });

  describe('merging', () => {
    const result = {
      contact: contacts[0], contactsMerged: 1, crewEntriesUpdated: 4, picNamesUpdated: 0, instructorNamesUpdated: 0,
      flightsUpdated: 3, signedFlightsSkipped: 1, dryRun: true,
    };
    const preview = (over: object = {}) =>
      ({ data: result, isSuccess: true, isFetching: false, isError: false, error: null, refetch: vi.fn(), ...over }) as unknown as
        ReturnType<typeof contactHooks.useContactMergePreview>;
    let merge: { mutateAsync: ReturnType<typeof vi.fn>; isPending: boolean };

    beforeEach(() => {
      merge = { mutateAsync: vi.fn().mockResolvedValue(result), isPending: false };
      vi.mocked(contactHooks.useMergeContacts).mockReturnValue(
        merge as unknown as ReturnType<typeof contactHooks.useMergeContacts>
      );
      vi.mocked(contactHooks.useContactMergePreview).mockReturnValue(preview());
    });

    const openDialog = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('button', { name: 'Merge' }));
      await user.click(screen.getByLabelText('Select Jonas Weber'));
      expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
      await user.click(screen.getByLabelText('Select Anna Meier'));
      await user.click(screen.getByRole('button', { name: 'Continue' }));
      return within(screen.getByRole('dialog', { name: 'Merge people' }));
    };

    it('previews the counts, then merges into the chosen name', async () => {
      const user = userEvent.setup();
      renderPage();
      const dialog = await openDialog(user);
      expect(dialog.getByText('3 flights are updated')).toBeInTheDocument();
      expect(dialog.getByText('1 signed flight keeps the name it was signed with')).toBeInTheDocument();

      await user.click(dialog.getByRole('radio', { name: /Anna Meier/ }));
      expect(merge.mutateAsync).not.toHaveBeenCalled();
      await user.click(dialog.getByRole('button', { name: 'Merge' }));

      const request = { targetId: 'c1', sourceIds: ['c2'], rewriteInstructorNames: true };
      expect(contactHooks.useContactMergePreview).toHaveBeenLastCalledWith(request);
      expect(merge.mutateAsync).toHaveBeenCalledWith(request);
      expect(await screen.findByRole('status')).toHaveTextContent('Merged into Anna Meier.');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Select Anna Meier')).not.toBeInTheDocument();
    });

    it('cannot merge before the preview has loaded', async () => {
      vi.mocked(contactHooks.useContactMergePreview).mockReturnValue(
        preview({ data: undefined, isSuccess: false, isFetching: true })
      );
      const user = userEvent.setup();
      renderPage();
      const dialog = await openDialog(user);
      expect(dialog.getByRole('button', { name: 'Merge' })).toBeDisabled();
    });

    it('is not offered with fewer than two people', () => {
      vi.mocked(contactHooks.useContacts).mockReturnValue(
        { data: [contacts[0]], isLoading: false, error: null } as ReturnType<typeof contactHooks.useContacts>
      );
      renderPage();
      expect(screen.queryByRole('button', { name: 'Merge' })).not.toBeInTheDocument();
    });

    describe('finding duplicates', () => {
      const third: Contact = { ...contacts[1], id: 'c3', name: 'J. Weber' };
      const suggestions = (over: object = {}) =>
        ({
          data: [
            { target: contacts[1], source: third, reason: 'initial' },
            { target: contacts[0], source: contacts[1], reason: 'similar_spelling' },
          ],
          isFetching: false, isError: false, error: null, refetch: vi.fn(), ...over,
        }) as unknown as ReturnType<typeof contactHooks.useContactMergeSuggestions>;

      const openWizard = async (user: ReturnType<typeof userEvent.setup>) => {
        renderPage();
        await user.click(screen.getByRole('button', { name: 'Find duplicates' }));
        return within(screen.getByRole('dialog', { name: 'Possible duplicates' }));
      };

      it('asks about one pair at a time and merges only on approval', async () => {
        vi.mocked(contactHooks.useContactMergeSuggestions).mockReturnValue(suggestions());
        const user = userEvent.setup();
        const dialog = await openWizard(user);

        expect(dialog.getByText('Are “Jonas Weber” and “J. Weber” the same person?')).toBeInTheDocument();
        expect(dialog.getByText('One name uses an initial.')).toBeInTheDocument();
        expect(dialog.getByText('2 suggestions left')).toBeInTheDocument();
        await user.click(dialog.getByRole('button', { name: 'Merge' }));
        expect(merge.mutateAsync).toHaveBeenCalledWith({ targetId: 'c2', sourceIds: ['c3'], rewriteInstructorNames: true });

        expect(await dialog.findByText('Are “Anna Meier” and “Jonas Weber” the same person?')).toHaveFocus();
        await user.click(dialog.getByRole('button', { name: 'Different people' }));
        expect(merge.mutateAsync).toHaveBeenCalledTimes(1);
        expect(dialog.getByText('Done. 1 duplicate merged.')).toBeInTheDocument();

        const close = dialog.getAllByRole('button', { name: 'Close' });
        await user.click(close[close.length - 1]);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      it('keeps the pair open when the merge fails', async () => {
        vi.mocked(contactHooks.useContactMergeSuggestions).mockReturnValue(suggestions());
        merge.mutateAsync.mockRejectedValue({ error: 'Contact not found' });
        const user = userEvent.setup();
        const dialog = await openWizard(user);
        await user.click(dialog.getByRole('button', { name: 'Merge' }));
        expect(dialog.getByText('Are “Jonas Weber” and “J. Weber” the same person?')).toBeInTheDocument();
      });

      it('says so when there is nothing to suggest', async () => {
        vi.mocked(contactHooks.useContactMergeSuggestions).mockReturnValue(suggestions({ data: [] }));
        const dialog = await openWizard(userEvent.setup());
        expect(dialog.getByText('No likely duplicates found.')).toBeInTheDocument();
      });

      it('does not claim a result while offline', async () => {
        vi.mocked(contactHooks.useContactMergeSuggestions).mockReturnValue(
          suggestions({ data: undefined, isPending: true, fetchStatus: 'paused' })
        );
        const dialog = await openWizard(userEvent.setup());
        expect(dialog.getByText('You are offline. The search needs a connection.')).toBeInTheDocument();
        expect(dialog.queryByText('No likely duplicates found.')).not.toBeInTheDocument();
      });

      it('offers a retry when the search fails', async () => {
        const failed = suggestions({ data: undefined, isError: true, error: {} });
        vi.mocked(contactHooks.useContactMergeSuggestions).mockReturnValue(failed);
        const user = userEvent.setup();
        const dialog = await openWizard(user);
        await user.click(dialog.getByRole('button', { name: 'Try again' }));
        expect(failed.refetch).toHaveBeenCalled();
      });
    });
  });
});
