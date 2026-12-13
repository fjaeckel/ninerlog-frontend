import type { components } from '../api/schema';

export type FlightTimeMethod = components['schemas']['FlightTimeMethod'];

export function parseHobbsReading(value: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 10 + Number(match[2] ?? '0');
}

export function formatHobbsReading(value: number | null | undefined, separator: 'comma' | 'dot' = 'dot'): string {
  if (value == null) return '';
  return `${Math.floor(value / 10)}${separator === 'comma' ? ',' : '.'}${value % 10}`;
}

export function hobbsMinutes(start: string, end: string): number | null {
  const first = parseHobbsReading(start);
  const last = parseHobbsReading(end);
  return first === null || last === null || last <= first ? null : (last - first) * 6;
}

type FlightTimeSource = Pick<components['schemas']['Flight'],
  'isSimulator' | 'flightTimeMethod' | 'hobbsStartTenths' | 'hobbsEndTenths' | 'manualTotalTime' | 'picTimeOverride' | 'dualTimeOverride'>;

/** True when a flight carries a Hobbs or entered time source or entered credits. */
export function hasNonBlockTimeSource(flight: FlightTimeSource | undefined): boolean {
  if (!flight || flight.isSimulator) return false;
  return (flight.flightTimeMethod ?? 'block') !== 'block' || flight.hobbsStartTenths != null ||
    flight.hobbsEndTenths != null || flight.manualTotalTime != null || !!flight.picTimeOverride || !!flight.dualTimeOverride;
}

/** Update fields that reset a flight's time source to block when it becomes an FSTD session. */
export function sessionTimeSourcePayload(flight: FlightTimeSource | undefined) {
  if (!hasNonBlockTimeSource(flight)) return {};
  return {
    flightTimeMethod: 'block' as const,
    hobbsStartTenths: null,
    hobbsEndTenths: null,
    manualTotalTime: null,
    ...(flight?.picTimeOverride ? { overridePicTime: null } : {}),
    ...(flight?.dualTimeOverride ? { overrideDualTime: null } : {}),
  };
}
