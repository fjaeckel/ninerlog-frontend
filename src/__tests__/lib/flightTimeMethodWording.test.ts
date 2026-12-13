import { describe, it, expect } from 'vitest';
import i18n from '../../i18n';

const de = (ns: string, key: string) => i18n.getFixedT('de', ns)(key);

describe('flight time method wording (de)', () => {
  it('names the entered method as a noun, not an imperative', () => {
    expect(de('flights', 'durationEntry.manual')).toBe('Eingegebene Flugzeit');
    expect(de('settings', 'flightTimeMethod.manual')).toBe('Eingegebene Flugzeit');
  });

  it('uses the dual received term of the flight form for the import and history labels', () => {
    const term = de('flights', 'fields.dualTime');
    expect(term).toBe('Doppelsteuer');
    expect(de('import', 'fields.dualTime')).toContain(term);
    expect(de('import', 'fields.dualTimeOverride')).toContain(term);
    expect(de('logbook', 'history.fields.dualTimeOverride')).toContain(term);
  });
});
