import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FlightForm from '../../components/flights/FlightForm';
import * as flights from '../../hooks/useFlights';
import * as aircraft from '../../hooks/useAircraft';
import * as licenses from '../../hooks/useLicenses';
import { useAuthStore } from '../../stores/authStore';

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  const ok = () => Promise.resolve({ data: undefined, error: undefined, response: new Response() });
  return { ...actual, apiClient: { GET: vi.fn(ok), POST: vi.fn(ok), PUT: vi.fn(ok), PATCH: vi.fn(ok), DELETE: vi.fn(ok) } };
});

const create = { mutateAsync: vi.fn(), isPending: false };
const update = { mutateAsync: vi.fn(), isPending: false };

const hobbsFlight = {
  id: 'f1', userId: 'u1', date: '2026-11-14', aircraftReg: 'N12345', aircraftType: 'C172',
  departureIcao: 'KORD', arrivalIcao: 'KORD', flightTimeMethod: 'hobbs',
  hobbsStartTenths: 15234, hobbsEndTenths: 15247, totalTime: 78, allLandings: 1,
  ifrTime: 0, crewMembers: [], remarks: 'Original', distance: 0, isSimulator: false,
};
const blockFlight = {
  ...hobbsFlight, flightTimeMethod: 'block', hobbsStartTenths: undefined, hobbsEndTenths: undefined,
  offBlockTime: '09:00:00', onBlockTime: '10:18:00',
};
const reviewFlight = {
  ...blockFlight, aircraftReg: 'N734TB', aircraftType: 'C182', offBlockTime: '14:00:00', onBlockTime: '15:36:00',
  totalTime: 96, picTime: 96, dualTime: 96, isPic: true, isDual: true, isFlightReview: true,
  crewMembers: [{ id: 'cm1', flightId: 'f1', contactId: null, name: 'Jane Instructor', role: 'Instructor' }],
};

const renderForm = (flightId?: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter><FlightForm flightId={flightId} onClose={vi.fn()} /></BrowserRouter>
  </QueryClientProvider>,
);
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => fireEvent.submit(screen.getByRole('button', { name: /^(log flight|update flight|log session|update session)$/i }).closest('form')!);
const fillRoute = () => {
  change(/aircraft registration/i, 'N12345');
  change(/^departure/i, 'KORD'); change(/^arrival/i, 'KORD');
};
const showOptions = () => fireEvent.click(screen.getByRole('button', { name: 'Hobbs, entered total or PIC/dual credits' }));
const updatePayload = () => update.mutateAsync.mock.calls[0][0].data;

beforeEach(() => {
  vi.clearAllMocks();
  create.mutateAsync.mockReset().mockResolvedValue({});
  update.mutateAsync.mockReset().mockResolvedValue({});
  useAuthStore.setState({ user: { id: 'u1', email: 'pilot@example.test', name: 'Pilot', createdAt: '', updatedAt: '', defaultFlightTimeMethod: 'manual', timeDisplayFormat: 'decimal', decimalSeparator: 'dot' } });
  vi.spyOn(flights, 'useCreateFlight').mockReturnValue(create as never);
  vi.spyOn(flights, 'useUpdateFlight').mockReturnValue(update as never);
  vi.spyOn(flights, 'useFlights').mockReturnValue({ data: { data: [] } } as never);
  vi.spyOn(flights, 'useFlight').mockReturnValue({ data: undefined } as never);
  vi.spyOn(aircraft, 'useAircraft').mockReturnValue({ data: [{ id: 'a1', registration: 'N12345', type: 'C172', isActive: true }] } as never);
  vi.spyOn(aircraft, 'useCreateAircraft').mockReturnValue({ mutateAsync: vi.fn() } as never);
  vi.spyOn(licenses, 'useLicenses').mockReturnValue({ data: [{ id: 'l1', regulatoryAuthority: 'FAA' }] } as never);
});
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }); vi.restoreAllMocks(); });

describe('entered PIC and dual credits', () => {
  it('T10: PIC and dual received above the total are not sent without a PIC-while-dual declaration', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1.1'); change(/^dual received$/i, '1.5');
    submit();
    expect(await screen.findByText(/PIC and dual received together exceed the total flight time \(1\.5h\)/)).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('T10: a credit above the total is not sent', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '2');
    submit();
    expect(await screen.findByText('Cannot exceed the total flight time (1.5h).')).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('T10: credits split within the total are sent', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1'); change(/^dual received$/i, '.5');
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0]).toMatchObject({ overridePicTime: 60, overrideDualTime: 30 });
  });

  it('T8: a declared PIC-while-dual flight review may enter the same minutes in both', async () => {
    useAuthStore.getState().updateUser({ defaultFlightTimeMethod: 'block', timeDisplayFormat: 'hm' });
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: reviewFlight } as never);
    renderForm('f1');
    await waitFor(() => expect(screen.getByLabelText(/i was pic/i)).toBeChecked());
    showOptions();
    change(/^pic(?: time)?$/i, '96'); change(/^dual received$/i, '96');
    submit();
    await waitFor(() => expect(update.mutateAsync).toHaveBeenCalledOnce());
    expect(updatePayload()).toMatchObject({ overridePicTime: 96, overrideDualTime: 96 });
  });
});

describe('24-hour limit', () => {
  it('rejects an entered total above 24 hours before sending', async () => {
    renderForm(); fillRoute(); change(/^total flight time/i, '24.1'); submit();
    expect(await screen.findByText('Enter a positive flight duration of at most 24 hours.')).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('accepts an entered total of exactly 24 hours', async () => {
    renderForm(); fillRoute(); change(/^total flight time/i, '24'); submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0]).toMatchObject({ manualTotalTime: 1440 });
  });

  it('rejects a Hobbs difference above 24 hours before sending', async () => {
    useAuthStore.getState().updateUser({ defaultFlightTimeMethod: 'hobbs' });
    renderForm(); fillRoute(); change(/hobbs start/i, '1000.0'); change(/hobbs end/i, '1024.1'); submit();
    expect(await screen.findByText('A Hobbs difference cannot exceed 24 hours.')).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });
});

describe('converting to a simulator session', () => {
  it('resets a Hobbs flight to block and clears its readings and entered total', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: { ...hobbsFlight, manualTotalTime: 80, picTime: 60, picTimeOverride: true } } as never);
    renderForm('f1');
    await screen.findByDisplayValue('1523.4');
    fireEvent.click(screen.getByRole('radio', { name: /simulator session/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/sets this entry to Block Time/);
    change(/fstd.*type|device type/i, 'FNPT II');
    change(/session.*time|simulated flight time/i, '1.5');
    submit();
    await waitFor(() => expect(update.mutateAsync).toHaveBeenCalledOnce());
    expect(updatePayload()).toMatchObject({
      isSimulator: true, flightTimeMethod: 'block',
      hobbsStartTenths: null, hobbsEndTenths: null, manualTotalTime: null, overridePicTime: null,
    });
  });

  it('adds nothing for a block flight without an entered total', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: blockFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('Original');
    fireEvent.click(screen.getByRole('radio', { name: /simulator session/i }));
    change(/fstd.*type|device type/i, 'FNPT II');
    change(/session.*time|simulated flight time/i, '1.5');
    submit();
    await waitFor(() => expect(update.mutateAsync).toHaveBeenCalledOnce());
    const sent = JSON.parse(JSON.stringify(updatePayload()));
    for (const key of ['flightTimeMethod', 'hobbsStartTenths', 'hobbsEndTenths', 'manualTotalTime']) expect(sent).not.toHaveProperty(key);
  });
});

describe('server flight time errors', () => {
  it('shows a translated message for the 24-hour rejection', async () => {
    useAuthStore.getState().updateUser({ timeDisplayFormat: 'hm' });
    update.mutateAsync.mockRejectedValue({ error: "a single flight's Hobbs or entered duration cannot exceed 24 hours (1440 minutes)" });
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: hobbsFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('1523.4');
    change(/^remarks/i, 'Changed'); submit();
    expect(await screen.findByText('A Hobbs or entered flight time cannot exceed 24 hours.')).toBeInTheDocument();
  });
});

describe('guard: block pilots without Hobbs or entered data', () => {
  beforeEach(() => useAuthStore.getState().updateUser({ defaultFlightTimeMethod: 'block', timeDisplayFormat: 'hm' }));

  it('A2/R3: a new block flight folds the time source and credits behind one link', () => {
    renderForm();
    expect(screen.queryByLabelText(/flight time tracking method/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^pic(?: time)?$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^dual received$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/aircraft type/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Clock times (UTC)')).not.toBeInTheDocument();
    showOptions();
    expect(screen.getByLabelText(/flight time tracking method/i)).toHaveValue('block');
    expect(screen.getByLabelText(/^pic(?: time)?$/i)).toBeInTheDocument();
  });

  it('stays open after switching back to block', () => {
    renderForm(); showOptions();
    change(/flight time tracking method/i, 'hobbs');
    change(/flight time tracking method/i, 'block');
    expect(screen.getByLabelText(/flight time tracking method/i)).toHaveValue('block');
  });

  it('A2: editing a block flight shows its total and sends no time source fields', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: blockFlight } as never);
    renderForm('f1');
    expect((await screen.findByText('Total Block Time')).parentElement).toHaveTextContent('1h 18m');
    expect(screen.getByText('Auto-Calculated Values')).toBeInTheDocument();
    expect(screen.queryByLabelText(/flight time tracking method/i)).not.toBeInTheDocument();
    change(/^remarks/i, 'Changed'); submit();
    await waitFor(() => expect(update.mutateAsync).toHaveBeenCalledOnce());
    const sent = JSON.parse(JSON.stringify(updatePayload()));
    for (const key of ['flightTimeMethod', 'manualTotalTime', 'hobbsStartTenths', 'hobbsEndTenths', 'overridePicTime', 'overrideDualTime', 'clockTimePolicy']) {
      expect(sent).not.toHaveProperty(key);
    }
  });

  it('data wins: a block flight with entered credits shows them', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: { ...blockFlight, picTime: 60, picTimeOverride: true } } as never);
    renderForm('f1');
    expect(await screen.findByLabelText(/^pic(?: time)?$/i)).toHaveValue(60);
  });
});

describe('existing duration fields keep minute entry under the decimal display preference', () => {
  beforeEach(() => useAuthStore.getState().updateUser({ defaultFlightTimeMethod: 'block', timeDisplayFormat: 'decimal' }));
  const setById = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });

  it.each([
    'nightTime', 'crossCountryTime', 'multiPilotTime', 'ifrTime', 'actualInstrumentTime', 'simulatedInstrumentTime',
    'groundTrainingTime', 'simulatedFlightTime', 'picusTime', 'spicTime', 'examinerTime', 'reliefTime',
  ])('T1: "90" in %s is sent as 90 minutes, as on main', async (field) => {
    renderForm(); fillRoute();
    setById('offBlockTime', '08:00'); fireEvent.blur(document.getElementById('offBlockTime')!);
    setById('onBlockTime', '09:30'); fireEvent.blur(document.getElementById('onBlockTime')!);
    fireEvent.click(screen.getByRole('button', { name: 'Instrument / IFR' }));
    fireEvent.click(screen.getByRole('button', { name: /training & currency/i }));
    const input = document.getElementById(field) as HTMLInputElement;
    expect(input.type).toBe('number');
    setById(field, '90');
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0][field]).toBe(90);
  });

  it('T1: "90" as simulator session time is sent as 90 minutes, as on main', async () => {
    renderForm();
    fireEvent.click(screen.getByRole('radio', { name: /simulator session/i }));
    change(/aircraft type/i, 'C172'); change(/fstd.*type|device type/i, 'FNPT II');
    setById('sessionTime', '90');
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0].simulatedFlightTime).toBe(90);
  });
});
