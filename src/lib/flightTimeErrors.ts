import type { TFunction } from 'i18next';
import { httpStatusOf } from '../api/client';
import { extractApiError } from './errors';

/** API 400 messages for flight time sources, keyed to `flights` translations. */
const FLIGHT_TIME_MESSAGES: Record<string, string> = {
  'flightTimeMethod must be block, hobbs or manual': 'flights:serverErrors.method',
  'the Hobbs start and end must be whole tenths between 0 and 9999999.9 hours': 'flights:hobbs.invalid',
  'the Hobbs end must be greater than Hobbs start': 'flights:hobbs.order',
  'the Hobbs meter readings require the Hobbs flight time method and cannot be used for simulator sessions': 'flights:serverErrors.hobbsMethod',
  'manual flight time must be a positive duration in integer minutes': 'flights:serverErrors.manualTime',
  'simulator sessions cannot contain an entered flight duration': 'flights:serverErrors.manualMethod',
  'totalTime must match the Hobbs meter difference': 'flights:serverErrors.hobbsTotal',
  "a single flight's Hobbs or entered duration cannot exceed 24 hours (1440 minutes)": 'flights:serverErrors.tooLong',
  'an FSTD session cannot keep a Hobbs or entered flight time: to convert this flight, send isSimulator true with flightTimeMethod "block", hobbsStartTenths null, hobbsEndTenths null and manualTotalTime null': 'flights:serverErrors.sessionTimeSource',
  'clockTimePolicy is required when clock times are removed together with a flight time source change: choose preserve or recalculate': 'flights:serverErrors.clockTimePolicy',
  'clockTimePolicy must be preserve or recalculate': 'flights:serverErrors.clockTimePolicy',
  'totalTime conflicts with manualTotalTime: send only manualTotalTime, or the same value in both': 'flights:serverErrors.totalConflict',
  'Invalid flight time': 'flights:serverErrors.invalidFlightTime',
};

/**
 * Localized message for a flight time 400 from a flight create or update,
 * or `undefined` when the error is not one of them.
 */
export function flightTimeErrorMessage(err: unknown, t: TFunction): string | undefined {
  const status = httpStatusOf(err);
  if (status !== undefined && status !== 400) return undefined;
  const key = FLIGHT_TIME_MESSAGES[extractApiError(err, '')];
  return key ? t(key) : undefined;
}
