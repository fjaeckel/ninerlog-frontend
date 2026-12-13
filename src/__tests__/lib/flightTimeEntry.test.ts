import { describe, expect, it } from 'vitest';
import { parseFlightTimeEntry, formatFlightTimeEntry, enteredCreditErrors } from '../../lib/flightTimeEntry';
describe('flight duration entry', () => {
  it.each([['1.5',90],['.5',30],['1,1',66],['1',60],['0',0],['1.383333',83]])('reads %s as %i minutes', (text, minutes) => {
    expect(parseFlightTimeEntry(text,'decimal')).toBe(minutes);
  });
  it.each(['','1.5abc','-1','Infinity','1e3','1,2.3','999999999'])('rejects %s', text => expect(parseFlightTimeEntry(text,'decimal')).toBeNull());
  it('keeps whole-number minute entry in h/m mode', () => expect(parseFlightTimeEntry('83','hm')).toBe(83));
  it('formats exact-minute records with sufficient precision', () => {
    expect(formatFlightTimeEntry(83,'decimal','dot')).toBe('1.38');
    expect(formatFlightTimeEntry(90,'decimal','comma')).toBe('1,5');
  });
});

describe('enteredCreditErrors', () => {
  it('accepts credits within the total', () => {
    expect(enteredCreditErrors(60, 30, 90, false)).toEqual({});
    expect(enteredCreditErrors(90, undefined, 90, false)).toEqual({});
    expect(enteredCreditErrors(0, 90, 90, false)).toEqual({});
  });
  it('rejects each credit above the total', () => {
    expect(enteredCreditErrors(91, 0, 90, true)).toEqual({ picTime: 'creditExceedsTotal' });
    expect(enteredCreditErrors(undefined, 91, 90, false)).toEqual({ dualTime: 'creditExceedsTotal' });
  });
  it('rejects overlapping credits unless declared PIC while dual', () => {
    expect(enteredCreditErrors(90, 90, 90, false)).toEqual({ dualTime: 'creditsExceedTotal' });
    expect(enteredCreditErrors(90, 90, 90, true)).toEqual({});
  });
  it('checks nothing without a known total', () => {
    expect(enteredCreditErrors(500, 500, null, false)).toEqual({});
  });
});
