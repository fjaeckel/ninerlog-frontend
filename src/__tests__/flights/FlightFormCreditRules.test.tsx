import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FlightForm from '@/components/flights/FlightForm';
import * as flights from '@/hooks/useFlights';
import * as aircraft from '@/hooks/useAircraft';
import * as licenses from '@/hooks/useLicenses';
import { useAuthStore } from '@/stores/authStore';
import type { User } from '@/types/api';

vi.mock('@/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/client')>();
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
const instructorFlight = {
  ...hobbsFlight, flightTimeMethod: 'manual', manualTotalTime: 90, hobbsStartTenths: undefined, hobbsEndTenths: undefined,
  totalTime: 90, isPic: false, isDual: true, dualTime: 90,
  crewMembers: [{ id: 'cm1', flightId: 'f1', contactId: null, name: 'Jane Instructor', role: 'Instructor' }],
};

const PILOT = { id: 'u1', email: 'pilot@example.test', name: 'Pilot', createdAt: '', updatedAt: '' } as User;
const setUser = (prefs: Partial<User>) => useAuthStore.setState({ user: { ...PILOT, ...prefs } });

const renderForm = (flightId?: string) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BrowserRouter><FlightForm flightId={flightId} onClose={vi.fn()} /></BrowserRouter>
  </QueryClientProvider>,
);
const change = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const setById = (id: string, value: string) => fireEvent.change(document.getElementById(id)!, { target: { value } });
const submit = () => fireEvent.submit(screen.getByRole('button', { name: /^(log flight|update flight)$/i }).closest('form')!);
const fillRoute = () => {
  change(/aircraft registration/i, 'N12345');
  change(/^departure/i, 'KORD'); change(/^arrival/i, 'KORD');
};
const showOptions = () => fireEvent.click(screen.getByRole('button', { name: 'Hobbs, entered total or PIC/dual credits' }));
const easaOnly = () => vi.spyOn(licenses, 'useLicenses').mockReturnValue({ data: [{ id: 'l1', regulatoryAuthority: 'EASA' }] } as never);

beforeEach(() => {
  vi.clearAllMocks();
  create.mutateAsync.mockReset().mockResolvedValue({});
  update.mutateAsync.mockReset().mockResolvedValue({});
  setUser({ defaultFlightTimeMethod: 'manual', timeDisplayFormat: 'decimal', decimalSeparator: 'dot' });
  vi.spyOn(flights, 'useCreateFlight').mockReturnValue(create as never);
  vi.spyOn(flights, 'useUpdateFlight').mockReturnValue(update as never);
  vi.spyOn(flights, 'useFlights').mockReturnValue({ data: { data: [] } } as never);
  vi.spyOn(flights, 'useFlight').mockReturnValue({ data: undefined } as never);
  vi.spyOn(aircraft, 'useAircraft').mockReturnValue({ data: [{ id: 'a1', registration: 'N12345', type: 'C172', isActive: true }] } as never);
  vi.spyOn(aircraft, 'useCreateAircraft').mockReturnValue({ mutateAsync: vi.fn() } as never);
  vi.spyOn(licenses, 'useLicenses').mockReturnValue({ data: [{ id: 'l1', regulatoryAuthority: 'FAA' }] } as never);
});
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }); vi.restoreAllMocks(); });

describe('preference refetch during an edit', () => {
  it('keeps unsaved changes when the decimal separator arrives from the server', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: hobbsFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('1523.4');
    change(/^remarks/i, 'Unsaved remark');
    act(() => useAuthStore.getState().updateUser({ decimalSeparator: 'comma', timeDisplayFormat: 'hm' }));
    expect(screen.getByLabelText(/^remarks/i)).toHaveValue('Unsaved remark');
    expect(screen.getByLabelText(/hobbs start/i)).toHaveValue('1523.4');
  });
});

describe('PIC-while-dual declaration', () => {
  it('is offered with a positive dual credit to an FAA pilot without an instructor', () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5');
    expect(screen.queryByLabelText(/i was pic/i)).not.toBeInTheDocument();
    change(/^dual received$/i, '1.5');
    expect(screen.getByLabelText(/i was pic/i)).toBeInTheDocument();
    change(/^dual received$/i, '0');
    expect(screen.queryByLabelText(/i was pic/i)).not.toBeInTheDocument();
  });

  it('G1/G2: an EASA-only pilot with a dual credit gets no toggle and the plain overlap message', async () => {
    easaOnly();
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1.1'); change(/^dual received$/i, '1.5');
    expect(screen.queryByLabelText(/i was pic/i)).not.toBeInTheDocument();
    submit();
    const message = await screen.findByText(/PIC and dual received together exceed the total flight time \(1\.5h\)/);
    expect(message.textContent).toBe('PIC and dual received together exceed the total flight time (1.5h).');
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('data wins: an EASA-only pilot sees the declaration on a flight already logged PIC while dual', async () => {
    easaOnly();
    vi.spyOn(flights, 'useFlight').mockReturnValue({
      data: { ...instructorFlight, crewMembers: [], isPic: true, isDual: true, picTime: 90, dualTime: 90, dualTimeOverride: true },
    } as never);
    renderForm('f1');
    await waitFor(() => expect(screen.getByLabelText(/i was pic/i)).toBeChecked());
  });

  it('a declared flight without an instructor sends both credits and isPic', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1.5'); change(/^dual received$/i, '1.5');
    fireEvent.click(screen.getByLabelText(/i was pic/i));
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0]).toMatchObject({ isPic: true, overridePicTime: 90, overrideDualTime: 90 });
  });

  it('the overlap message points to the toggle while it is offered', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1.1'); change(/^dual received$/i, '1.5');
    submit();
    expect(await screen.findByText(/PIC and dual received together exceed the total flight time \(1\.5h\)\. If you were PIC while receiving instruction, tick/)).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('without the toggle the message does not point to it', async () => {
    easaOnly();
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: instructorFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('Original');
    expect(screen.queryByLabelText(/i was pic/i)).not.toBeInTheDocument();
    change(/^pic(?: time)?$/i, '0.5');
    submit();
    const message = await screen.findByText(/dual received is calculated as 1\.5h/);
    expect(message.textContent).not.toMatch(/I was PIC/);
    expect(update.mutateAsync).not.toHaveBeenCalled();
  });
});

describe('derived counterpart credit', () => {
  it('a dual credit alone without an instructor meets PIC derived as the total', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^dual received$/i, '0.5');
    submit();
    expect(await screen.findByText(/Without an instructor on board, PIC is calculated as 1\.5h/)).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('a PIC credit alone with an instructor meets dual derived as the total', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: instructorFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('Original');
    change(/^pic(?: time)?$/i, '0.5');
    submit();
    expect(await screen.findByText(/With an instructor or examiner on board, dual received is calculated as 1\.5h/)).toBeInTheDocument();
    expect(update.mutateAsync).not.toHaveBeenCalled();
  });

  it('a PIC credit with its dual counterpart entered is sent', async () => {
    vi.spyOn(flights, 'useFlight').mockReturnValue({ data: instructorFlight } as never);
    renderForm('f1');
    await screen.findByDisplayValue('Original');
    change(/^pic(?: time)?$/i, '0.5'); change(/^dual received$/i, '1');
    submit();
    await waitFor(() => expect(update.mutateAsync).toHaveBeenCalledOnce());
    expect(update.mutateAsync.mock.calls[0][0].data).toMatchObject({ overridePicTime: 30, overrideDualTime: 60 });
  });

  it('PIC plus PICUS above the total is not sent', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, '1');
    fireEvent.click(screen.getByRole('button', { name: /training & currency/i }));
    setById('picusTime', '31');
    submit();
    expect(await screen.findByText('PIC, dual received, PICUS, SPIC and relief time together exceed the total flight time (1.5h).')).toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });
});

describe('duration entry messages', () => {
  it('an hm pilot typing 1.5 as PIC sees one translated message', async () => {
    setUser({ defaultFlightTimeMethod: 'manual', timeDisplayFormat: 'hm' });
    renderForm(); fillRoute();
    change(/^total flight time/i, '90'); change(/^pic(?: time)?$/i, '1.5');
    expect(screen.getByText('Enter whole minutes, for example 90.')).toBeInTheDocument();
    submit();
    await waitFor(() => expect(screen.getAllByText('Enter whole minutes, for example 90.')).toHaveLength(1));
    expect(screen.queryByText(/invalid input|expected (number|int)/i)).not.toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('a decimal pilot typing abc as PIC sees exactly one translated message', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5'); change(/^pic(?: time)?$/i, 'abc');
    submit();
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter decimal hours, for example 1.5 or .5.');
    expect(screen.queryByText(/invalid input|expected (number|int)/i)).not.toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('a decimal pilot typing abc as the total sees exactly one translated message', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, 'abc');
    submit();
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
    expect(screen.queryByText('Enter a positive flight duration of at most 24 hours.')).not.toBeInTheDocument();
  });

  it('a fractional night time shows a translated message', async () => {
    setUser({ defaultFlightTimeMethod: 'manual', timeDisplayFormat: 'hm' });
    renderForm(); fillRoute();
    change(/^total flight time/i, '90'); setById('nightTime', '1.5');
    submit();
    expect(await screen.findByText('Enter whole minutes, for example 90.')).toBeInTheDocument();
    expect(screen.queryByText(/invalid input|expected (number|int)/i)).not.toBeInTheDocument();
  });
});

describe('identical block times', () => {
  it('flags the block times instead of a zero total', async () => {
    setUser({ defaultFlightTimeMethod: 'block', timeDisplayFormat: 'hm' });
    renderForm(); fillRoute();
    const offBlock = (document.getElementById('offBlockTime') as HTMLInputElement).value;
    expect(offBlock).not.toBe('');
    expect(document.getElementById('onBlockTime')).toHaveValue(offBlock);
    showOptions();
    change(/^pic(?: time)?$/i, '60');
    submit();
    expect(await screen.findByText(/Off-block and on-block are the same time/)).toBeInTheDocument();
    expect(screen.queryByText(/Cannot exceed/)).not.toBeInTheDocument();
    expect(create.mutateAsync).not.toHaveBeenCalled();
  });

  it('G: a block flight without credits keeps main behaviour', async () => {
    setUser({ defaultFlightTimeMethod: 'block', timeDisplayFormat: 'hm' });
    renderForm(); fillRoute();
    setById('offBlockTime', '08:00'); fireEvent.blur(document.getElementById('offBlockTime')!);
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
  });
});

describe('time source switching', () => {
  it('leaving Entered drops the typed total instead of keeping it as an override', async () => {
    renderForm(); fillRoute();
    change(/^total flight time/i, '1.5');
    change(/flight time tracking method/i, 'block');
    expect(screen.queryByText(/entered override/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^total flight time/i)).not.toBeInTheDocument();
    setById('offBlockTime', '08:00'); fireEvent.blur(document.getElementById('offBlockTime')!);
    setById('onBlockTime', '09:00'); fireEvent.blur(document.getElementById('onBlockTime')!);
    submit();
    await waitFor(() => expect(create.mutateAsync).toHaveBeenCalledOnce());
    expect(create.mutateAsync.mock.calls[0][0]).not.toHaveProperty('manualTotalTime');
  });

  it('the optional clocks stay open while the pilot clears the only clock', () => {
    renderForm(); fillRoute();
    const details = screen.getByText('Optional clock times (UTC)').closest('details')!;
    fireEvent.click(screen.getByText('Optional clock times (UTC)'));
    details.open = true; fireEvent(details, new Event('toggle'));
    setById('offBlockTime', '08:00'); fireEvent.blur(document.getElementById('offBlockTime')!);
    expect(details.open).toBe(true);
    setById('offBlockTime', ''); fireEvent.blur(document.getElementById('offBlockTime')!);
    expect(details.open).toBe(true);
  });
});
