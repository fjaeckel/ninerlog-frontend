import type { DecimalSeparator, TimeDisplayFormat } from './duration';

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

/** Longest Hobbs or entered flight time the API accepts, in minutes. */
export const MAX_SOURCE_MINUTES = 1440;

export type CreditError = 'creditExceedsTotal' | 'creditsExceedTotal';

/**
 * Entered PIC and dual received credits the API rejects for a flight of
 * `total` minutes: each above the total, or both positive and together above
 * it on a flight not declared PIC while receiving instruction.
 */
export function enteredCreditErrors(
  pic: number | undefined,
  dual: number | undefined,
  total: number | null,
  picWhileDual: boolean,
): Partial<Record<'picTime' | 'dualTime', CreditError>> {
  if (total === null || !Number.isFinite(total)) return {};
  const errors: Partial<Record<'picTime' | 'dualTime', CreditError>> = {};
  if (pic !== undefined && pic > total) errors.picTime = 'creditExceedsTotal';
  if (dual !== undefined && dual > total) errors.dualTime = 'creditExceedsTotal';
  if (errors.picTime || errors.dualTime) return errors;
  if (pic !== undefined && dual !== undefined && pic > 0 && dual > 0 && !picWhileDual && pic + dual > total) {
    errors.dualTime = 'creditsExceedTotal';
  }
  return errors;
}
