import { describe, expect, it } from 'vitest';
import i18n from '../../i18n';
import { flightTimeErrorMessage } from '../../lib/flightTimeErrors';

const t = i18n.t.bind(i18n);

describe('flightTimeErrorMessage', () => {
  it.each([
    ["a single flight's Hobbs or entered duration cannot exceed 24 hours (1440 minutes)", 'A Hobbs or entered flight time cannot exceed 24 hours.'],
    ['the Hobbs end must be greater than Hobbs start', 'Hobbs End must be greater than Hobbs Start.'],
    ['clockTimePolicy is required when clock times are removed together with a flight time source change: choose preserve or recalculate', 'Choose how to handle recorded night time and event splits before removing clock times.'],
  ])('translates %s', (error, text) => {
    expect(flightTimeErrorMessage({ error }, t)).toBe(text);
  });
  it('returns undefined for other errors', () => {
    expect(flightTimeErrorMessage({ error: 'Failed to update flight' }, t)).toBeUndefined();
  });
});
