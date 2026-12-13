import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FlightDetailPage from '../../pages/flights/FlightDetailPage';

const flightState: { data: Record<string, unknown> } = { data: {} };
const deleteMutate = vi.fn();

vi.mock('../../hooks/useFlights', () => ({
  useFlight: () => ({ data: flightState.data, isLoading: false, error: null }),
  useDeleteFlight: () => ({ mutateAsync: deleteMutate, isPending: false }),
}));
vi.mock('../../hooks/useLogbook', () => ({
  useIsStrictLogbook: () => true,
  useLogbookStrictness: () => 'strict',
  useLogbookMode: () => ({ data: { strict: true, since: '2026-07-17T10:00:00Z' } }),
  useFlightRevisions: () => ({ data: [], isError: false }),
}));
vi.mock('../../components/flights/SignatureSection', () => ({ SignatureSection: () => null }));
vi.mock('../../components/flights/FlightCrewCard', () => ({ FlightCrewCard: () => null }));
vi.mock('../../components/flights/FlightForm', () => ({ default: () => null }));
vi.mock('../../components/flights/FlightNeighborNav', () => ({ default: () => null }));

const baseFlight = {
  id: 'f1', userId: 'u1', date: '2026-08-14', aircraftReg: 'D-EABC', aircraftType: 'C172',
  departureIcao: 'EDDF', arrivalIcao: 'EDDH', departureTime: '09:15', arrivalTime: '10:45',
  totalTime: 95, picTime: 95, dualTime: 0, nightTime: 0, ifrTime: 0, soloTime: 0, crossCountryTime: 95,
  landingsDay: 1, landingsNight: 0, allLandings: 1, takeoffsDay: 1, takeoffsNight: 0,
  isSimulator: false, isPassenger: false, crewMembers: [], signatureId: null,
  createdAt: '2026-08-14T12:00:00Z', updatedAt: '2026-08-14T12:00:00Z',
};

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/flights/f1']}>
        <Routes>
          <Route path="/flights/:flightId" element={<FlightDetailPage />} />
          <Route path="/flights" element={<p>flights list</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe('FlightDetailPage flight time source', () => {
  beforeEach(() => vi.clearAllMocks());

  it('A2: a block flight keeps its block time heading and shows no method', () => {
    flightState.data = baseFlight;
    renderPage();
    expect(screen.getByRole('heading', { name: 'Block Times' })).toBeInTheDocument();
    expect(screen.getByText('Total Block Time')).toBeInTheDocument();
    expect(screen.queryByText('Flight Time Tracking Method')).not.toBeInTheDocument();
  });

  it('T9: a Hobbs flight shows its method and readings', () => {
    flightState.data = { ...baseFlight, flightTimeMethod: 'hobbs', hobbsStartTenths: 15234, hobbsEndTenths: 15247, totalTime: 78 };
    renderPage();
    expect(screen.getByRole('heading', { name: 'Total Flight Time' })).toBeInTheDocument();
    expect(screen.getByText('Hobbs Time')).toBeInTheDocument();
    expect(screen.getByText('1523,4')).toBeInTheDocument();
  });

  it('a block flight with an entered total shows the entered override', () => {
    flightState.data = { ...baseFlight, manualTotalTime: 90, totalTime: 90 };
    renderPage();
    expect(screen.getByText('Flight Time Tracking Method')).toBeInTheDocument();
    expect(screen.getByText('Total flight time · entered override')).toBeInTheDocument();
  });
});
