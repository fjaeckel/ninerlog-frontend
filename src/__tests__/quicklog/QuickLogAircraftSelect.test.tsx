import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import QuickLogPage from '../../pages/quicklog/QuickLogPage';
import * as useAircraftHook from '../../hooks/useAircraft';
import * as useFlightSessionHook from '../../hooks/useFlightSession';

const base = {
  userId: 'user-1', make: 'Cessna', model: '172', isComplex: false, isHighPerformance: false,
  isTailwheel: false, notes: null, createdAt: '', updatedAt: '',
};

function mockFleet(fleet: Array<Record<string, unknown>>) {
  vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
    data: fleet, isLoading: false, error: null,
  } as unknown as ReturnType<typeof useAircraftHook.useAircraft>);
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <QuickLogPage />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

describe('QuickLogPage aircraft select', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    vi.spyOn(useAircraftHook, 'useCreateAircraft').mockReturnValue({
      mutateAsync: vi.fn(), isPending: false,
    } as unknown as ReturnType<typeof useAircraftHook.useCreateAircraft>);
    vi.spyOn(useFlightSessionHook, 'useCurrentFlightSession').mockReturnValue({
      data: null, isLoading: false,
    } as unknown as ReturnType<typeof useFlightSessionHook.useCurrentFlightSession>);
    vi.spyOn(useFlightSessionHook, 'useRecordFlightSessionEvent').mockReturnValue({
      mutateAsync: vi.fn(), isPending: false,
    } as unknown as ReturnType<typeof useFlightSessionHook.useRecordFlightSessionEvent>);
    vi.spyOn(useFlightSessionHook, 'useDiscardFlightSession').mockReturnValue({
      mutateAsync: vi.fn(), isPending: false,
    } as unknown as ReturnType<typeof useFlightSessionHook.useDiscardFlightSession>);
    vi.spyOn(useFlightSessionHook, 'useQuickLogQueueSync').mockReturnValue(undefined as never);
  });

  it('lists active aircraft at top level and folds inactive ones into their own group', () => {
    mockFleet([
      { ...base, id: 'a1', registration: 'D-EACT', type: 'C172', isActive: true },
      { ...base, id: 'a2', registration: 'D-EOLD', type: 'C150', isActive: false },
    ]);
    renderPage();

    const select = screen.getByLabelText(/aircraft/i) as HTMLSelectElement;
    const group = select.querySelector('optgroup');
    expect(group).not.toBeNull();
    expect(group!.label).toMatch(/inactive/i);
    expect(within(group as HTMLElement).getByRole('option', { name: /D-EOLD/ })).toBeInTheDocument();

    const active = screen.getByRole('option', { name: /D-EACT/ });
    expect(active.parentElement).toBe(select);
  });

  it('renders no inactive group when the whole fleet is active', () => {
    mockFleet([{ ...base, id: 'a1', registration: 'D-EACT', type: 'C172', isActive: true }]);
    renderPage();
    expect(screen.getByLabelText(/aircraft/i).querySelector('optgroup')).toBeNull();
  });

  it('preselects the only active aircraft, ignoring inactive ones', () => {
    mockFleet([
      { ...base, id: 'a1', registration: 'D-EACT', type: 'C172', isActive: true },
      { ...base, id: 'a2', registration: 'D-EOLD', type: 'C150', isActive: false },
    ]);
    renderPage();
    expect(screen.getByLabelText(/aircraft/i)).toHaveValue('D-EACT');
  });
});
