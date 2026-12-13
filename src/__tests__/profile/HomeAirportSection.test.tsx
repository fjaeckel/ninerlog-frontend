import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HomeAirportSection } from '../../components/profile/HomeAirportSection';

vi.mock('../../hooks/useProfile', () => ({
  useCurrentUser: vi.fn(),
  useUpdateHomeAirport: vi.fn(),
}));
vi.mock('../../hooks/useMaps', () => ({
  useAirport: vi.fn(),
  useAirportSearch: vi.fn(() => ({ data: [] })),
}));

import { useCurrentUser, useUpdateHomeAirport } from '../../hooks/useProfile';
import { useAirport } from '../../hooks/useMaps';

const renderWithClient = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

const withUser = (homeAirport: string | null) =>
  vi.mocked(useCurrentUser).mockReturnValue({ data: { homeAirport } } as never);

const mockSave = (impl?: (code: string) => Promise<unknown>) => {
  const mutateAsync = vi.fn().mockImplementation(impl ?? (async (code: string) => ({ homeAirport: code || null })));
  vi.mocked(useUpdateHomeAirport).mockReturnValue({ mutateAsync, isPending: false } as never);
  return mutateAsync;
};

describe('HomeAirportSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useAirport).mockReturnValue({ data: undefined } as never);
  });

  it('explains the automatic fallback when no home airport is set', () => {
    withUser(null);
    mockSave();

    renderWithClient(<HomeAirportSection />);

    expect(screen.getByText(/most-visited airport in your logbook is used/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  });

  it('shows the stored home airport with its name', () => {
    withUser('KPAO');
    vi.mocked(useAirport).mockReturnValue({ data: { icao: 'KPAO', name: 'Palo Alto Airport' } } as never);
    mockSave();

    renderWithClient(<HomeAirportSection />);

    expect(screen.getByRole('combobox')).toHaveValue('KPAO');
    expect(screen.getByText('Home base: KPAO — Palo Alto Airport')).toBeInTheDocument();
  });

  it('saves a typed code upper-cased', async () => {
    withUser(null);
    const save = mockSave();

    renderWithClient(<HomeAirportSection />);
    await userEvent.type(screen.getByRole('combobox'), 'kpao');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(save).toHaveBeenCalledWith('KPAO'));
    expect(await screen.findByText('Home airport saved.')).toBeInTheDocument();
  });

  it('clears the setting with an empty string', async () => {
    withUser('KPAO');
    const save = mockSave();

    renderWithClient(<HomeAirportSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    await waitFor(() => expect(save).toHaveBeenCalledWith(''));
    expect(await screen.findByText(/most-visited airport is used again/i)).toBeInTheDocument();
  });

  it('reports an unknown airport code in the UI language, not the API sentence', async () => {
    withUser(null);
    mockSave(async () => {
      throw { error: 'Unknown home airport code', code: 'unknown_airport', httpStatus: 400 };
    });

    renderWithClient(<HomeAirportSection />);
    await userEvent.type(screen.getByRole('combobox'), 'XQ9Z');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(/isn't in the airport database/i)).toBeInTheDocument();
    expect(screen.queryByText('Unknown home airport code')).not.toBeInTheDocument();
  });

  it('asks for a pick instead of saving a typed airport name', async () => {
    withUser(null);
    const save = mockSave();

    renderWithClient(<HomeAirportSection />);
    await userEvent.type(screen.getByRole('combobox'), 'Konz Konen');

    expect(screen.getByText(/pick an airport from the list/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.type(screen.getByRole('combobox'), '{Enter}');
    expect(save).not.toHaveBeenCalled();
  });

  it('shows a generic failure for other errors', async () => {
    withUser(null);
    mockSave(async () => {
      throw { httpStatus: 503 };
    });

    renderWithClient(<HomeAirportSection />);
    await userEvent.type(screen.getByRole('combobox'), 'EDDF');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Could not save the home airport.')).toBeInTheDocument();
  });
});
