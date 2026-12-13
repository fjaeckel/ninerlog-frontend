import { describe, expect, it } from 'vitest';
import { parseFlightTimeEntry, formatFlightTimeEntry, enteredCreditErrors, creditRole, durationEntryInvalid, type CreditCheck } from '@/lib/flightTimeEntry';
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

const check = (overrides: Partial<CreditCheck>): CreditCheck => ({
  pic: undefined, dual: undefined, total: 90, declared: false, receivingInstruction: false, role: null, declaredFunction: 0, ...overrides,
});

describe('enteredCreditErrors', () => {
  it('accepts credits within the total', () => {
    expect(enteredCreditErrors(check({ pic: 60, dual: 30 }))).toEqual({});
    expect(enteredCreditErrors(check({ pic: 90 }))).toEqual({});
    expect(enteredCreditErrors(check({ pic: 0, dual: 90 }))).toEqual({});
  });
  it('rejects each credit above the total', () => {
    expect(enteredCreditErrors(check({ pic: 91, dual: 0, declared: true }))).toEqual({ picTime: { error: 'creditExceedsTotal' } });
    expect(enteredCreditErrors(check({ dual: 91 }))).toEqual({ dualTime: { error: 'creditExceedsTotal' } });
  });
  it('rejects overlapping credits unless declared PIC while dual', () => {
    expect(enteredCreditErrors(check({ pic: 90, dual: 90 }))).toEqual({ dualTime: { error: 'creditsExceedTotal' } });
    expect(enteredCreditErrors(check({ pic: 90, dual: 90, declared: true }))).toEqual({});
  });
  it('checks nothing without a known total or an entered credit', () => {
    expect(enteredCreditErrors(check({ pic: 500, dual: 500, total: null }))).toEqual({});
    expect(enteredCreditErrors(check({ declaredFunction: 500, role: 'pic' }))).toEqual({});
  });

  describe('derived counterpart', () => {
    it('PIC role: a dual credit meets PIC derived as the total', () => {
      expect(enteredCreditErrors(check({ dual: 30, role: 'pic' }))).toEqual({ dualTime: { error: 'derivedPicExceedsTotal', derived: 90 } });
    });
    it('PIC role: a declaration with a dual credit resolves to PIC while dual', () => {
      expect(enteredCreditErrors(check({ dual: 30, role: 'pic', declared: true }))).toEqual({});
    });
    it('PIC role: a PIC credit leaves dual at zero', () => {
      expect(enteredCreditErrors(check({ pic: 60, role: 'pic' }))).toEqual({});
    });
    it('dual received: a PIC credit meets dual derived as the total', () => {
      expect(enteredCreditErrors(check({ pic: 30, role: 'dualReceiving', receivingInstruction: true })))
        .toEqual({ picTime: { error: 'derivedDualExceedsTotal', derived: 90 } });
    });
    it('dual received: a declared PIC credit may share the derived dual', () => {
      expect(enteredCreditErrors(check({ pic: 30, role: 'dualReceiving', receivingInstruction: true, declared: true }))).toEqual({});
    });
    it('dual received: a dual credit alone is accepted', () => {
      expect(enteredCreditErrors(check({ dual: 60, role: 'dualReceiving', receivingInstruction: true }))).toEqual({});
    });
    it('derives the counterpart after declared function time', () => {
      expect(enteredCreditErrors(check({ dual: 61, role: 'pic', declaredFunction: 60 })))
        .toEqual({ dualTime: { error: 'derivedPicExceedsTotal', derived: 30 } });
      expect(enteredCreditErrors(check({ dual: 30, role: 'pic', declaredFunction: 60 })))
        .toEqual({ dualTime: { error: 'functionTimeExceedsTotal' } });
      expect(enteredCreditErrors(check({ dual: 60, role: 'dualReceiving', receivingInstruction: true, declaredFunction: 30 }))).toEqual({});
    });
    it('derives nothing for an uncertain role', () => {
      expect(enteredCreditErrors(check({ dual: 30 }))).toEqual({});
      expect(enteredCreditErrors(check({ pic: 30, receivingInstruction: true }))).toEqual({});
    });
  });

  describe('function time', () => {
    it('rejects PIC plus PICUS, SPIC and relief above the total', () => {
      expect(enteredCreditErrors(check({ pic: 60, declaredFunction: 31 }))).toEqual({ picTime: { error: 'functionTimeExceedsTotal' } });
      expect(enteredCreditErrors(check({ pic: 60, declaredFunction: 30 }))).toEqual({});
    });
    it('counts the PIC-while-dual overlap once', () => {
      expect(enteredCreditErrors(check({ pic: 60, dual: 60, declared: true, receivingInstruction: true, declaredFunction: 30 }))).toEqual({});
      expect(enteredCreditErrors(check({ pic: 90, dual: 60, declared: true, receivingInstruction: true, declaredFunction: 30 })))
        .toEqual({ picTime: { error: 'functionTimeExceedsTotal' } });
    });
  });
});

describe('creditRole', () => {
  it('is dual received with an instructor or examiner who is not the user', () => {
    expect(creditRole([{ role: 'Instructor', name: 'Jane Doe' }], 'Amelia Earhart', 0)).toBe('dualReceiving');
    expect(creditRole([{ role: 'Examiner', name: 'Jane Doe' }, { role: 'PIC', name: 'X' }], 'Amelia Earhart', 0)).toBe('dualReceiving');
  });
  it('is uncertain when the instructor may be the user', () => {
    expect(creditRole([{ role: 'Instructor', name: 'Earhart, Amelia' }], 'Amelia Earhart', 0)).toBeNull();
    expect(creditRole([{ role: 'Instructor', name: 'Jane Doe' }], '', 0)).toBeNull();
  });
  it('is PIC without instructing or co-pilot roles', () => {
    expect(creditRole([], 'Amelia Earhart', 0)).toBe('pic');
    expect(creditRole([{ role: 'Passenger', name: 'P' }, { role: 'Student', name: 'S' }], 'Amelia Earhart', 30)).toBe('pic');
  });
  it('is uncertain with co-pilot roles or declared function time and no crew', () => {
    expect(creditRole([{ role: 'PIC', name: 'Captain' }], 'Amelia Earhart', 0)).toBeNull();
    expect(creditRole([{ role: 'SafetyPilot', name: 'S' }], 'Amelia Earhart', 0)).toBeNull();
    expect(creditRole([], 'Amelia Earhart', 30)).toBeNull();
  });
});

describe('durationEntryInvalid', () => {
  it('flags fractional, negative and unparsed minutes', () => {
    expect(durationEntryInvalid(undefined)).toBe(false);
    expect(durationEntryInvalid(90)).toBe(false);
    expect(durationEntryInvalid(1.5)).toBe(true);
    expect(durationEntryInvalid(-1)).toBe(true);
    expect(durationEntryInvalid(Number.NaN)).toBe(true);
  });
});
