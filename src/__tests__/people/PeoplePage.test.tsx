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
      contact: contacts[0], contactsMerged: 1, crewEntriesUpdated: 4, instructorNamesUpdated: 0,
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
  });
});
