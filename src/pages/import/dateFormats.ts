import type { TFunction } from 'i18next';

/** Go layouts offered for a date column, in display order. */
export const DATE_FORMAT_LAYOUTS = ['02.01.2006', '2/1/2006', '1/2/2006', '1/2/06', '2006-01-02'] as const;

const TOKENS: ReadonlyArray<[string, (t: TFunction) => string]> = [
  ['January', (t) => t('dateFormats.month').repeat(4)],
  ['Jan', (t) => t('dateFormats.month').repeat(3)],
  ['2006', (t) => t('dateFormats.year').repeat(4)],
  ['Z07:00', () => '±hh:mm'],
  ['-07:00', () => '±hh:mm'],
  ['01', (t) => t('dateFormats.month').repeat(2)],
  ['02', (t) => t('dateFormats.day').repeat(2)],
  ['06', (t) => t('dateFormats.year').repeat(2)],
  ['15', () => 'hh'],
  ['04', () => 'mm'],
  ['05', () => 'ss'],
  ['1', (t) => t('dateFormats.month').repeat(2)],
  ['2', (t) => t('dateFormats.day').repeat(2)],
];

/** Localised label for a Go date layout, e.g. "02.01.2006" → "DD.MM.YYYY" / "TT.MM.JJJJ". */
export function dateFormatLabel(layout: string, t: TFunction): string {
  let out = '';
  let rest = layout;
  while (rest.length > 0) {
    const token = TOKENS.find(([go]) => rest.startsWith(go));
    if (token) {
      out += token[1](t);
      rest = rest.slice(token[0].length);
      continue;
    }
    if (/[0-9A-Za-z]/.test(rest[0])) return t('dateFormats.custom');
    out += rest[0];
    rest = rest.slice(1);
  }
  return out;
}

/** Options for a date column: the fixed layouts, with `current` taking the slot of a fixed layout that shares its label. */
export function dateFormatOptions(current: string | undefined, t: TFunction): Array<{ value: string; label: string }> {
  const options = DATE_FORMAT_LAYOUTS.map((value) => ({ value: value as string, label: dateFormatLabel(value, t) }));
  if (!current || options.some((o) => o.value === current)) return options;
  const label = dateFormatLabel(current, t);
  const slot = options.findIndex((o) => o.label === label);
  if (slot >= 0) options[slot] = { value: current, label };
  else options.push({ value: current, label });
  return options;
}
