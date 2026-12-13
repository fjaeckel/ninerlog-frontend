import { describe, it, expect } from 'vitest';
import i18n from '../../i18n';
import { dateFormatLabel, dateFormatOptions } from '../../pages/import/dateFormats';

const en = i18n.getFixedT('en', 'import');
const de = i18n.getFixedT('de', 'import');
const TEMPLATE_LAYOUTS = ['2006-01-02', '1/2/2006', '02.01.2006', '02/01/2006', '01/02/2006'];

describe('dateFormatLabel', () => {
  it('localises the tokens', () => {
    expect(dateFormatLabel('02.01.2006', en)).toBe('DD.MM.YYYY');
    expect(dateFormatLabel('02.01.2006', de)).toBe('TT.MM.JJJJ');
    expect(dateFormatLabel('1/2/06', de)).toBe('MM/TT/JJ');
    expect(dateFormatLabel('2 Jan 2006', en)).toBe('DD MMM YYYY');
  });

  it('never shows a raw Go layout for a template layout', () => {
    for (const layout of TEMPLATE_LAYOUTS) {
      for (const t of [en, de]) expect(dateFormatLabel(layout, t)).not.toMatch(/[0-9]/);
    }
    expect(dateFormatLabel('Monday 2006', en)).toBe('Format suggested by the template');
  });
});

describe('dateFormatOptions', () => {
  it('offers DD.MM.YYYY and puts a suggested layout in the slot with the same label', () => {
    expect(dateFormatOptions(undefined, en).map((o) => o.value)).toContain('02.01.2006');
    const options = dateFormatOptions('01/02/2006', en);
    expect(options.filter((o) => o.label === 'MM/DD/YYYY')).toEqual([{ value: '01/02/2006', label: 'MM/DD/YYYY' }]);
    expect(new Set(options.map((o) => o.label)).size).toBe(options.length);
  });

  it('appends an unknown layout under its own label', () => {
    const options = dateFormatOptions('2006/01/02', en);
    expect(options[options.length - 1]).toEqual({ value: '2006/01/02', label: 'YYYY/MM/DD' });
  });
});
