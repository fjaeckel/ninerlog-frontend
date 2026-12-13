import type { DecimalSeparator, TimeDisplayFormat } from '@/lib/duration';

const MAX_MINUTES = 2147483647n;

export function parseFlightTimeEntry(input: string, format: TimeDisplayFormat): number | null {
  const text = input.trim();
  if (!/^(?:\d{1,9}(?:[.,]\d{1,6})?|[.,]\d{1,6})$/.test(text)) return null;
  const [whole = '', fraction = ''] = text.replace(',', '.').split('.');
  const scale = 10n ** BigInt(fraction.length);
  const amount = BigInt(whole || '0') * scale + BigInt(fraction || '0');
  const hours = format === 'decimal' || fraction.length > 0;
  const minutes = hours ? (amount * 60n + scale / 2n) / scale : amount;
  return minutes <= MAX_MINUTES ? Number(minutes) : null;
}

export function formatFlightTimeEntry(minutes: number | undefined, format: TimeDisplayFormat, separator: DecimalSeparator): string {
  if (minutes === undefined || !Number.isFinite(minutes)) return '';
  if (format === 'hm') return String(minutes);
  let text = (minutes / 60).toFixed(minutes % 6 === 0 ? 1 : 2);
  if (separator === 'comma') text = text.replace('.', ',');
  return text;
}

/** Whether an entered duration value is one the duration input flags itself: not whole, non-negative minutes. */
export function durationEntryInvalid(minutes: number | undefined, min = 0): boolean {
  return minutes !== undefined && (!Number.isInteger(minutes) || minutes < min);
}

/** Longest Hobbs or entered flight time the API accepts, in minutes. */
export const MAX_SOURCE_MINUTES = 1440;

export type CreditError =
  | 'creditExceedsTotal'
  | 'creditsExceedTotal'
  | 'derivedDualExceedsTotal'
  | 'derivedPicExceedsTotal'
  | 'functionTimeExceedsTotal';

export interface CreditIssue {
  error: CreditError;
  /** The counterpart credit the API derives, in minutes. */
  derived?: number;
}

/** The pilot role the API resolves from the crew, as far as it is certain here. */
export type CreditRole = 'dualReceiving' | 'pic';

export interface CreditCheck {
  /** Entered PIC credit in minutes, or undefined for automatic. */
  pic: number | undefined;
  /** Entered dual received credit in minutes, or undefined for automatic. */
  dual: number | undefined;
  /** Flight total in minutes, or null when unknown. */
  total: number | null;
  /** The `isPic` declaration the flight is saved with. */
  declared: boolean;
  /** An instructor or examiner is in the crew. */
  receivingInstruction: boolean;
  /** The resolved role, or null when it is not certain. */
  role: CreditRole | null;
  /** Entered PICUS, SPIC and relief minutes. */
  declaredFunction: number;
}

type CreditField = 'picTime' | 'dualTime';

const INSTRUCTING_ROLES = new Set(['Instructor', 'Examiner']);
const COPILOT_ROLES = new Set(['PIC', 'SIC', 'SafetyPilot']);

const nameTokens = (name: string) => name.toLowerCase().split(/[\s,]+/).filter(Boolean).sort().join(' ');

/** Whether a crew name can refer to the user; a superset of the API's MatchesUser. */
function mayBeUser(name: string, userName: string): boolean {
  const user = nameTokens(userName);
  return user === '' || nameTokens(name) === user;
}

/**
 * Role per flightrules.DetermineRole where the crew alone decides it: dual
 * received with an instructor or examiner who is not the user, PIC without
 * instructing or co-pilot roles. Null otherwise.
 */
export function creditRole(
  crew: ReadonlyArray<{ role: string; name?: string | null }>,
  userName: string,
  declaredFunction: number,
): CreditRole | null {
  const instructing = crew.filter((m) => INSTRUCTING_ROLES.has(m.role));
  if (instructing.some((m) => !mayBeUser(m.name ?? '', userName))) return 'dualReceiving';
  if (instructing.length > 0 || crew.some((m) => COPILOT_ROLES.has(m.role))) return null;
  if (crew.length === 0 && declaredFunction > 0) return null;
  return 'pic';
}

/**
 * Entered PIC and dual received credits the API rejects. Mirrors
 * flightcalc.ApplyAutoCalculations and calculatePICDual for the counterpart
 * credit left automatic, then models.Flight.ValidateTimeDistribution.
 */
export function enteredCreditErrors(check: CreditCheck): Partial<Record<CreditField, CreditIssue>> {
  const { pic, dual, total, declared, declaredFunction } = check;
  if (total === null || !Number.isFinite(total) || (pic === undefined && dual === undefined)) return {};
  const errors: Partial<Record<CreditField, CreditIssue>> = {};
  if (pic !== undefined && pic > total) errors.picTime = { error: 'creditExceedsTotal' };
  if (dual !== undefined && dual > total) errors.dualTime = { error: 'creditExceedsTotal' };
  if (errors.picTime || errors.dualTime) return errors;

  const derived = Math.max(0, total - declaredFunction);
  const role = check.role === 'pic' && declared && (dual ?? 0) > 0 ? 'dualReceiving' : check.role;
  let effectivePic = pic ?? 0;
  let effectiveDual = dual ?? 0;
  let both = declared && (check.receivingInstruction || (dual ?? 0) > 0);
  if (role === 'dualReceiving') {
    both = declared;
    effectiveDual = dual ?? derived;
    effectivePic = pic ?? (declared ? derived : 0);
  } else if (role === 'pic') {
    both = false;
    effectivePic = pic ?? derived;
  }

  if (effectivePic > 0 && effectiveDual > 0 && !both && effectivePic + effectiveDual > total) {
    if (pic !== undefined && dual !== undefined) return { dualTime: { error: 'creditsExceedTotal' } };
    if (pic === undefined) return { dualTime: { error: 'derivedPicExceedsTotal', derived: effectivePic } };
    return { picTime: { error: 'derivedDualExceedsTotal', derived: effectiveDual } };
  }
  const overlap = both ? Math.min(effectivePic, effectiveDual) : 0;
  if (effectivePic + effectiveDual + declaredFunction - overlap > total) {
    return { [pic !== undefined ? 'picTime' : 'dualTime']: { error: 'functionTimeExceedsTotal' } };
  }
  return {};
}
