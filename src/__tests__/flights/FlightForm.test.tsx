import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import FlightForm from '../../components/flights/FlightForm';
import * as useFlightsHook from '../../hooks/useFlights';
import * as useLicensesHook from '../../hooks/useLicenses';
import * as useAircraftHook from '../../hooks/useAircraft';

const renderWithProviders = (component: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>{component}</BrowserRouter>
    </QueryClientProvider>
  );
};

const mockLicense = {
  id: 'lic-1',
  userId: 'user-1',
  licenseType: 'EASA_PPL' as const,
  licenseNumber: 'PPL-12345',
  issuingAuthority: 'EASA',
  issueDate: '2024-01-01',
  expiryDate: null,
  isActive: true,
  createdAt: '2024-01-01T00:00:00Z',
  updatedAt: '2024-01-01T00:00:00Z',
};

describe('FlightForm', () => {
  const mockCreate = {
    mutateAsync: vi.fn(),
    isPending: false,
  };

  const mockUpdate = {
    mutateAsync: vi.fn(),
    isPending: false,
  };

  const mockOnClose = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(useFlightsHook, 'useCreateFlight').mockReturnValue(mockCreate as any);
    vi.spyOn(useFlightsHook, 'useUpdateFlight').mockReturnValue(mockUpdate as any);
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    } as any);
    vi.spyOn(useLicensesHook, 'useLicenses').mockReturnValue({
      data: [mockLicense],
      isLoading: false,
      error: null,
    } as any);
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [],
      isLoading: false,
      error: null,
    } as any);
    vi.spyOn(useAircraftHook, 'useCreateAircraft').mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as any);
  });

  afterEach(() => {
    // Ensure fake timers from individual tests don't leak into the next test
    // and break userEvent.
    vi.useRealTimers();
  });

  it('renders all form sections', () => {
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    expect(screen.getByText('Basic Information')).toBeInTheDocument();
    expect(screen.getByText('Route & Times (UTC)')).toBeInTheDocument();
    expect(screen.getByText('Takeoffs & Landings')).toBeInTheDocument();
  });

  it('renders basic form fields', () => {
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    expect(screen.getByLabelText(/^date/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/aircraft registration/i)).toBeInTheDocument();
  });

  it('renders route and time fields including block times', () => {
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    expect(screen.getByLabelText(/departure/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/arrival/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/off-block/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Takeoff')).toBeInTheDocument();
    expect(screen.getByLabelText('Landing')).toBeInTheDocument();
    expect(screen.getByLabelText(/on-block/i)).toBeInTheDocument();
  });

  it('pre-fills off-block and on-block time with current UTC time on new flight creation', () => {
    vi.useFakeTimers();
    // ISO string with explicit Z suffix — getUTCHours() == 09, getUTCMinutes() == 07
    const fakeNow = new Date('2026-03-15T09:07:00Z');
    vi.setSystemTime(fakeNow);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    // Expected value computed the same way as the component (UTC hours/minutes)
    const expected = `${String(fakeNow.getUTCHours()).padStart(2, '0')}:${String(fakeNow.getUTCMinutes()).padStart(2, '0')}`;
    expect(expected).toBe('09:07');
    const offBlock = screen.getByLabelText(/off-block/i) as HTMLInputElement;
    expect(offBlock.value).toBe(expected);

    // On-block is mirrored from off-block to reduce mobile time-wheel scrolling.
    const onBlock = screen.getByLabelText(/on-block/i) as HTMLInputElement;
    expect(onBlock.value).toBe(expected);

    // Takeoff and Landing should remain empty
    const takeoff = screen.getByLabelText('Takeoff') as HTMLInputElement;
    expect(takeoff.value).toBe('');
    const landing = screen.getByLabelText('Landing') as HTMLInputElement;
    expect(landing.value).toBe('');

    vi.useRealTimers();
  });

  it('does not pre-fill off-block time when editing an existing flight', async () => {
    const existingFlight = {
      id: 'flight-edit',
      userId: 'user-1',
      licenseId: 'lic-1',
      date: '2026-01-15',
      aircraftReg: 'D-EFGH',
      aircraftType: 'C172',
      departureIcao: 'EDDF',
      arrivalIcao: 'EDDH',
      departureTime: '14:30:00',
      arrivalTime: '16:00:00',
      offBlockTime: '14:15:00',
      onBlockTime: '16:10:00',
      totalTime: 90,
      isPic: true,
      isDual: false,
      picTime: 90,
      dualTime: 0,
      nightTime: 0,
      ifrTime: 0,
      landingsDay: 1,
      landingsNight: 0,
      allLandings: 1,
      takeoffsDay: 1,
      takeoffsNight: 0,
      soloTime: 90,
      crossCountryTime: 90,
      distance: 185.3,
      remarks: '',
      createdAt: '2026-01-15T00:00:00Z',
      updatedAt: '2026-01-15T00:00:00Z',
    };

    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: existingFlight,
      isLoading: false,
      error: null,
    } as any);

    renderWithProviders(<FlightForm flightId="flight-edit" onClose={mockOnClose} />);

    await waitFor(() => {
      const offBlock = screen.getByLabelText(/off-block/i) as HTMLInputElement;
      expect(offBlock.value).toBe('14:15');
    });
  });

  it('flags a time that does not parse', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.type(screen.getByLabelText('Takeoff'), '25:99');
    await user.tab();
    fireEvent.submit(screen.getByRole('button', { name: /log flight/i }).closest('form')!);

    expect(await screen.findByText(/enter a valid time/i)).toBeInTheDocument();
    expect(mockCreate.mutateAsync).not.toHaveBeenCalled();
  });

  it('renders time fields in the Instrument / IFR drawer', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    // IFR Time is inside the collapsed Instrument / IFR drawer
    expect(screen.queryByLabelText(/ifr time/i)).not.toBeInTheDocument();

    // Expand Instrument / IFR
    await user.click(screen.getByRole('button', { name: /instrument \/ ifr/i }));

    expect(screen.getByLabelText(/ifr time/i)).toBeInTheDocument();
  });

  it('renders landing fields', () => {
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    expect(screen.getByLabelText(/^landings$/i)).toBeInTheDocument();
  });

  it('validates required fields', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    // Clear the date field (it has a default)
    const dateInput = screen.getByLabelText(/^date/i);
    await user.clear(dateInput);

    await user.click(screen.getByRole('button', { name: /log flight/i }));

    await waitFor(() => {
      expect(screen.getByText(/aircraft registration is required/i)).toBeInTheDocument();
    });
  });

  it('submits new flight with valid data', async () => {
    const user = userEvent.setup();
    mockCreate.mutateAsync.mockResolvedValueOnce({});

    // Mock fleet so aircraft type auto-fills when registration matches
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [{
        id: 'ac-1', userId: 'user-1', registration: 'D-EFGH', type: 'C172',
        make: 'Cessna', model: '172 Skyhawk', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      }],
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.clear(screen.getByLabelText(/^date/i));
    await user.type(screen.getByLabelText(/^date/i), '2026-01-15');
    await user.type(screen.getByLabelText(/aircraft registration/i), 'D-EFGH');
    await user.type(screen.getByLabelText(/departure/i), 'EDDF');
    await user.type(screen.getByLabelText(/arrival/i), 'EDDH');
    // Time fields accept shorthand and commit on blur
    await user.clear(screen.getByLabelText(/off-block/i));
    await user.type(screen.getByLabelText(/off-block/i), '1415');
    await user.clear(screen.getByLabelText(/on-block/i));
    await user.type(screen.getByLabelText(/on-block/i), '16.10');
    await user.type(screen.getByLabelText('Takeoff'), '14:30');
    await user.type(screen.getByLabelText('Landing'), '4:00 pm');
    await user.tab();

    // Submit via form submit event directly
    fireEvent.submit(screen.getByRole('button', { name: /log flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          aircraftReg: 'D-EFGH',
          aircraftType: 'C172',
          departureIcao: 'EDDF',
          arrivalIcao: 'EDDH',
          offBlockTime: '14:15:00',
          onBlockTime: '16:10:00',
          departureTime: '14:30:00',
          arrivalTime: '16:00:00',
        })
      );
      expect(mockOnClose).toHaveBeenCalled();
    });
  });

  it('uppercases aircraft registration and type', async () => {
    const user = userEvent.setup();
    mockCreate.mutateAsync.mockResolvedValueOnce({});

    // Mock fleet so aircraft type auto-fills (already uppercase from fleet data)
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [{
        id: 'ac-1', userId: 'user-1', registration: 'D-EFGH', type: 'C172',
        make: 'Cessna', model: '172 Skyhawk', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      }],
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.clear(screen.getByLabelText(/^date/i));
    await user.type(screen.getByLabelText(/^date/i), '2026-01-15');
    await user.type(screen.getByLabelText(/aircraft registration/i), 'd-efgh');
    await user.type(screen.getByLabelText(/departure/i), 'eddf');
    await user.type(screen.getByLabelText(/arrival/i), 'eddh');
    fireEvent.change(screen.getByLabelText(/off-block/i), { target: { value: '14:15' } });
    fireEvent.change(screen.getByLabelText('Takeoff'), { target: { value: '14:30' } });
    fireEvent.change(screen.getByLabelText('Landing'), { target: { value: '16:00' } });
    fireEvent.change(screen.getByLabelText(/on-block/i), { target: { value: '16:10' } });

    fireEvent.submit(screen.getByRole('button', { name: /log flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          aircraftReg: 'D-EFGH',
          aircraftType: 'C172',
          departureIcao: 'EDDF',
          arrivalIcao: 'EDDH',
        })
      );
    });
  });

  it('populates form when editing existing flight', async () => {
    const existingFlight = {
      id: 'flight-1',
      userId: 'user-1',
      licenseId: 'lic-1',
      date: '2026-01-15',
      aircraftReg: 'D-EFGH',
      aircraftType: 'C172',
      departureIcao: 'EDDF',
      arrivalIcao: 'EDDH',
      departureTime: '14:30:00',
      arrivalTime: '16:00:00',
      offBlockTime: '14:15:00',
      onBlockTime: '16:10:00',
      totalTime: 90,
      isPic: true,
      isDual: false,
      picTime: 90,
      dualTime: 0,
      nightTime: 0,
      ifrTime: 0,
      landingsDay: 2,
      landingsNight: 0,
      allLandings: 2,
      takeoffsDay: 2,
      takeoffsNight: 0,
      soloTime: 90,
      crossCountryTime: 90,
      distance: 185.3,
      remarks: 'Training flight',
      createdAt: '2026-01-15T00:00:00Z',
      updatedAt: '2026-01-15T00:00:00Z',
    };

    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: existingFlight,
      isLoading: false,
      error: null,
    } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/aircraft registration/i)).toHaveValue('D-EFGH');
      // Aircraft type is a hidden input
      expect(document.querySelector<HTMLInputElement>('input[name="aircraftType"]')?.value).toBe('C172');
      expect(screen.getByRole('button', { name: /update flight/i })).toBeInTheDocument();
    });
  });

  it('sends night and cross-country time only when the pilot enters them', async () => {
    const user = userEvent.setup();
    mockCreate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [{
        id: 'ac-1', userId: 'user-1', registration: 'D-EFGH', type: 'C172',
        make: 'Cessna', model: '172 Skyhawk', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      }],
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    expect(screen.getByLabelText(/^night time/i)).toHaveAttribute('placeholder', 'Auto');
    expect(screen.getByText(/auto from civil twilight/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reset to auto/i })).not.toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^date/i));
    await user.type(screen.getByLabelText(/^date/i), '2026-01-15');
    await user.type(screen.getByLabelText(/aircraft registration/i), 'D-EFGH');
    await user.type(screen.getByLabelText(/departure/i), 'EDDF');
    await user.type(screen.getByLabelText(/arrival/i), 'EDDH');
    fireEvent.change(screen.getByLabelText(/off-block/i), { target: { value: '14:15' } });
    fireEvent.change(screen.getByLabelText(/on-block/i), { target: { value: '16:10' } });
    await user.type(screen.getByLabelText(/^night time/i), '30');

    expect(screen.getByText(/entered by you/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reset to auto/i })).toBeInTheDocument();

    fireEvent.submit(screen.getByRole('button', { name: /log flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockCreate.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ nightTime: 30 }));
      expect(mockCreate.mutateAsync).toHaveBeenCalledWith(
        expect.not.objectContaining({ crossCountryTime: expect.anything() })
      );
    });
  });

  it('sends null to return an overridden time to auto when the field is emptied', async () => {
    const user = userEvent.setup();
    mockUpdate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: {
        id: 'flight-1', userId: 'user-1', date: '2026-01-15',
        aircraftReg: 'D-EFGH', aircraftType: 'C172',
        departureIcao: 'EDDF', arrivalIcao: 'EDDH',
        offBlockTime: '14:15:00', onBlockTime: '16:10:00',
        departureTime: '14:30:00', arrivalTime: '16:00:00',
        totalTime: 115, isPic: true, isDual: false, picTime: 115, dualTime: 0,
        nightTime: 30, nightTimeOverride: true,
        crossCountryTime: 115, crossCountryTimeOverride: false,
        ifrTime: 0, landingsDay: 1, landingsNight: 0, allLandings: 1,
        takeoffsDay: 1, takeoffsNight: 0, soloTime: 115, distance: 185.3,
        remarks: null, createdAt: '', updatedAt: '',
      },
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/^night time/i)).toHaveValue(30);
    });
    expect(screen.getByLabelText(/cross-country time/i)).toHaveValue(null);
    expect(screen.getByText(/auto: 1h 55m/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /reset to auto/i }));
    expect(screen.getByLabelText(/^night time/i)).toHaveValue(null);

    fireEvent.submit(screen.getByRole('button', { name: /update flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'flight-1',
          data: expect.objectContaining({ nightTime: null }),
        })
      );
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ crossCountryTime: expect.anything() }),
        })
      );
    });
  });

  const takeoffFlight = (overrides: Record<string, unknown>) => ({
    id: 'flight-1', userId: 'user-1', date: '2026-01-15',
    aircraftReg: 'D-EFGH', aircraftType: 'C172',
    departureIcao: 'EDDF', arrivalIcao: 'EDDH',
    offBlockTime: '14:15:00', onBlockTime: '16:10:00',
    totalTime: 115, isPic: true, isDual: false, picTime: 115, dualTime: 0,
    nightTime: 0, crossCountryTime: 115, ifrTime: 0,
    landingsDay: 3, landingsNight: 0, allLandings: 3,
    takeoffsDay: 1, takeoffsNight: 0, soloTime: 115, distance: 185.3,
    remarks: null, createdAt: '', updatedAt: '',
    ...overrides,
  });

  it('leaves derived takeoffs empty and unsent when editing', async () => {
    mockUpdate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: takeoffFlight({ takeoffsDayOverride: false, takeoffsNightOverride: false }),
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/^landings/i)).toHaveValue(3);
    });
    expect(screen.getByLabelText(/day takeoffs/i)).toHaveValue(null);
    expect(screen.getByLabelText(/night takeoffs/i)).toHaveValue(null);

    fireEvent.submit(screen.getByRole('button', { name: /update flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({ takeoffsDay: expect.anything() }),
        })
      );
    });
  });

  it('sends null to return overridden takeoffs to auto when the field is emptied', async () => {
    const user = userEvent.setup();
    mockUpdate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({
      data: takeoffFlight({ takeoffsDayOverride: true, takeoffsNightOverride: false }),
      isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    await waitFor(() => {
      expect(screen.getByLabelText(/day takeoffs/i)).toHaveValue(1);
    });
    expect(screen.getByText(/takeoffs: 1, landings: 3/i)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/day takeoffs/i));
    expect(screen.queryByText(/normally every landing has a takeoff/i)).not.toBeInTheDocument();

    fireEvent.submit(screen.getByRole('button', { name: /update flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ takeoffsDay: null }),
        })
      );
    });
  });

  const flightWithCrew = {
    id: 'flight-1', userId: 'user-1', date: '2026-01-15',
    aircraftReg: 'D-EFGH', aircraftType: 'C172',
    departureIcao: 'EDDF', arrivalIcao: 'EDDH',
    offBlockTime: '14:15:00', onBlockTime: '16:10:00',
    totalTime: 115, isPic: true, isDual: false, picTime: 115, dualTime: 0,
    nightTime: 0, crossCountryTime: 115, ifrTime: 0,
    landingsDay: 1, landingsNight: 0, allLandings: 1,
    takeoffsDay: 1, takeoffsNight: 0, soloTime: 0, distance: 185.3,
    remarks: null, createdAt: '', updatedAt: '',
    crewMembers: [
      { id: 'cm-1', flightId: 'flight-1', contactId: 'c-1', name: 'Anna Imported', role: 'Student' },
    ],
  };

  it('changes the role of a crew member in place and saves it', async () => {
    const user = userEvent.setup();
    mockUpdate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({ data: flightWithCrew, isLoading: false, error: null } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    const rolePill = await screen.findByRole('combobox', { name: 'Role of Anna Imported' });
    await user.selectOptions(rolePill, 'Instructor');
    expect(screen.getAllByText('Anna Imported')).toHaveLength(1);

    fireEvent.submit(screen.getByRole('button', { name: /update flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            crewMembers: [{ contactId: 'c-1', name: 'Anna Imported', role: 'Instructor' }],
            instructorName: 'Anna Imported',
          }),
        })
      );
    });
  });

  it('sends an empty crew when the last person is removed from an existing flight', async () => {
    const user = userEvent.setup();
    mockUpdate.mutateAsync.mockResolvedValueOnce({});
    vi.spyOn(useFlightsHook, 'useFlight').mockReturnValue({ data: flightWithCrew, isLoading: false, error: null } as any);

    renderWithProviders(<FlightForm flightId="flight-1" onClose={mockOnClose} />);

    await user.click(await screen.findByRole('button', { name: 'Remove Anna Imported' }));
    fireEvent.submit(screen.getByRole('button', { name: /update flight/i }).closest('form')!);

    await waitFor(() => {
      expect(mockUpdate.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ crewMembers: [] }) })
      );
    });
  });

  it('calls onClose when cancel is clicked', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('shows aircraft autocomplete suggestions when typing registration', async () => {
    const user = userEvent.setup();
    const mockAircraft = [
      {
        id: 'ac-1', userId: 'user-1', registration: 'D-EFGH', type: 'C172',
        make: 'Cessna', model: '172 Skyhawk', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      },
      {
        id: 'ac-2', userId: 'user-1', registration: 'D-ABCD', type: 'PA28',
        make: 'Piper', model: 'Cherokee', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      },
    ];
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: mockAircraft, isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    const regInput = screen.getByLabelText(/aircraft registration/i);
    await user.type(regInput, 'D-E');

    await waitFor(() => {
      expect(screen.getByText('D-EFGH')).toBeInTheDocument();
    });
  });

  it('lists the active fleet when the empty registration field is focused', async () => {
    const user = userEvent.setup();
    const base = {
      userId: 'user-1', make: 'Cessna', model: '172', isComplex: false, isHighPerformance: false,
      isTailwheel: false, notes: null, createdAt: '', updatedAt: '',
    };
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [
        { ...base, id: 'ac-1', registration: 'D-EACT', type: 'C172', isActive: true },
        { ...base, id: 'ac-2', registration: 'D-EOLD', type: 'C150', isActive: false },
      ],
      isLoading: false, error: null,
    } as unknown as ReturnType<typeof useAircraftHook.useAircraft>);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.click(screen.getByLabelText(/aircraft registration/i));

    await waitFor(() => {
      expect(screen.getByText('D-EACT')).toBeInTheDocument();
    });
    expect(screen.queryByText('D-EOLD')).not.toBeInTheDocument();

    await user.click(screen.getByText('D-EACT'));
    expect(screen.getByLabelText(/aircraft registration/i)).toHaveValue('D-EACT');
    expect(document.querySelector<HTMLInputElement>('input[name="aircraftType"]')?.value).toBe('C172');
  });

  it('closes the aircraft picker when focus leaves the registration field', async () => {
    const user = userEvent.setup();
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [{
        id: 'ac-1', userId: 'user-1', registration: 'D-EACT', type: 'C172', make: 'Cessna', model: '172',
        isComplex: false, isHighPerformance: false, isTailwheel: false, isActive: true,
        notes: null, createdAt: '', updatedAt: '',
      }],
      isLoading: false, error: null,
    } as unknown as ReturnType<typeof useAircraftHook.useAircraft>);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.click(screen.getByLabelText(/aircraft registration/i));
    expect(screen.getByText('D-EACT')).toBeInTheDocument();
    await user.tab();
    expect(screen.queryByText('D-EACT')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText(/aircraft registration/i));
    expect(screen.getByText('D-EACT')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByText('D-EACT')).not.toBeInTheDocument();
    expect(mockOnClose).not.toHaveBeenCalled();
  });

  it('fills the type from the fleet entry registered on the flight date', async () => {
    const user = userEvent.setup();
    const base = {
      userId: 'user-1', registration: 'N123AB', isComplex: false, isHighPerformance: false,
      isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
    };
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [
        { ...base, id: 'c172', type: 'C172', make: 'Cessna', model: '172', validTo: '2019-12-31' },
        { ...base, id: 'pa16', type: 'PA16', make: 'Piper', model: 'Clipper', validFrom: '2020-01-01' },
      ],
      isLoading: false, error: null,
    } as unknown as ReturnType<typeof useAircraftHook.useAircraft>);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2015-06-01' } });
    await user.type(screen.getByLabelText(/aircraft registration/i), 'N123AB');
    const type = document.querySelector<HTMLInputElement>('input[name="aircraftType"]')!;
    await waitFor(() => expect(type).toHaveValue('C172'));
    expect(screen.queryByText(/save "N123AB" to your fleet/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^date/i), { target: { value: '2024-06-01' } });
    await waitFor(() => expect(type).toHaveValue('PA16'));
  });

  it('auto-fills aircraft type when selecting from suggestions', async () => {
    const user = userEvent.setup();
    const mockAircraft = [
      {
        id: 'ac-1', userId: 'user-1', registration: 'D-EFGH', type: 'C172',
        make: 'Cessna', model: '172 Skyhawk', isComplex: false, isHighPerformance: false,
        isTailwheel: false, isActive: true, notes: null, createdAt: '', updatedAt: '',
      },
    ];
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: mockAircraft, isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    const regInput = screen.getByLabelText(/aircraft registration/i);
    await user.type(regInput, 'D-E');

    await waitFor(() => {
      expect(screen.getByText('D-EFGH')).toBeInTheDocument();
    });

    await user.click(screen.getByText('D-EFGH'));

    await waitFor(() => {
      expect(screen.getByLabelText(/aircraft registration/i)).toHaveValue('D-EFGH');
      // Aircraft type is auto-filled into a hidden input
      expect(document.querySelector<HTMLInputElement>('input[name="aircraftType"]')?.value).toBe('C172');
    });
  });

  it('shows quick-add prompt for unrecognized registration', async () => {
    const user = userEvent.setup();
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [], isLoading: false, error: null,
    } as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.type(screen.getByLabelText(/aircraft registration/i), 'N12345');

    await waitFor(() => {
      expect(screen.getByText(/new aircraft\? save/i)).toBeInTheDocument();
    });
  });

  it('quick-adds aircraft to fleet from flight form', async () => {
    const user = userEvent.setup();
    const mockCreateAircraft = { mutateAsync: vi.fn().mockResolvedValueOnce({}), isPending: false };
    vi.spyOn(useAircraftHook, 'useAircraft').mockReturnValue({
      data: [], isLoading: false, error: null,
    } as any);
    vi.spyOn(useAircraftHook, 'useCreateAircraft').mockReturnValue(mockCreateAircraft as any);

    renderWithProviders(<FlightForm onClose={mockOnClose} />);

    await user.type(screen.getByLabelText(/aircraft registration/i), 'N12345');

    await waitFor(() => {
      expect(screen.getByText(/new aircraft\? save/i)).toBeInTheDocument();
    });

    await user.click(screen.getByText(/new aircraft\? save/i));

    // Quick-add form should appear with type, make, and model fields
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/type/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/make/i)).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/model/i)).toBeInTheDocument();
    });

    await user.type(screen.getByPlaceholderText(/type/i), 'C152');
    await user.type(screen.getByPlaceholderText(/make/i), 'Cessna');
    await user.type(screen.getByPlaceholderText(/model/i), '152');
    await user.click(screen.getByRole('button', { name: /save aircraft/i }));

    await waitFor(() => {
      expect(mockCreateAircraft.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          registration: 'N12345',
          type: 'C152',
          make: 'Cessna',
          model: '152',
        })
      );
    });
  });
});
