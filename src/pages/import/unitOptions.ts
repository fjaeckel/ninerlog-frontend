import type { ImportColumnMapping } from '../../hooks/useImport';

const TIME_SOURCE_FIELDS = new Set<string>(['flightTimeMethod', 'hobbsStart', 'hobbsEnd', 'manualTotalTime', 'picTime', 'dualTime', 'picTimeOverride', 'dualTimeOverride']);

/** True when a mapping uses a time-source field or a unit, date format or total policy other than the suggested one. */
export function needsUnitOptions(mappings: ImportColumnMapping[], suggested: ImportColumnMapping[]): boolean {
  return mappings.some((m) => {
    const hint = suggested.find((s) => s.sourceColumn === m.sourceColumn);
    return TIME_SOURCE_FIELDS.has(m.targetField) ||
      (m.durationUnit ?? 'auto') !== (hint?.durationUnit ?? 'auto') ||
      (m.totalTimePolicy ?? 'calculated') !== (hint?.totalTimePolicy ?? 'calculated') ||
      (m.dateFormat ?? '') !== (hint?.dateFormat ?? '');
  });
}
