import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ImportPreviewResponse } from '../../hooks/useImport';
import { useFormatPrefs } from '../../hooks/useFormatPrefs';

type PreviewRow = ImportPreviewResponse['flights'][number];
type Filter = 'all' | PreviewRow['status'];

const PAGE_SIZE = 50;

const STATUS_BADGES: Record<PreviewRow['status'], string> = {
  valid: 'badge-current',
  duplicate: 'badge-expiring',
  error: 'badge-expired',
};

/** The rows of an import preview, filterable by status and paged. */
export function ImportPreviewTable({ preview }: { preview: ImportPreviewResponse }) {
  const { t } = useTranslation('import');
  const [filter, setFilter] = useState<Filter>(preview.errorCount > 0 ? 'error' : 'all');
  const [page, setPage] = useState(1);

  const filters: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: t('previewFilter.all'), count: preview.flights.length },
    { value: 'error', label: t('previewSummary.errors'), count: preview.errorCount },
    { value: 'duplicate', label: t('previewSummary.duplicates'), count: preview.duplicateCount },
    { value: 'valid', label: t('previewSummary.valid'), count: preview.validCount },
  ];

  const rows = filter === 'all' ? preview.flights : preview.flights.filter((f) => f.status === filter);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectFilter = (next: Filter) => {
    setFilter(next);
    setPage(1);
  };

  const headings = ['row', 'status', 'details', 'date', 'aircraft', 'route', 'crew'] as const;

  return (
    <div className="card">
      <div className="flex flex-col gap-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="section-title">{t('preview')}</h2>
        <div className="max-w-full overflow-x-auto">
          <div className="segmented" role="group" aria-label={t('previewFilter.label')}>
            {filters.map((f) => (
              <button
                key={f.value}
                type="button"
                className="segment whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                aria-pressed={filter === f.value}
                disabled={f.value !== 'all' && f.count === 0}
                onClick={() => selectFilter(f.value)}
              >
                {f.label} <span className="tabular-nums">({f.count})</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {preview.errorCount > 0 && (
        <div className="flex gap-2 mb-4 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-300 text-sm">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          {t('previewErrorsHint', { count: preview.errorCount })}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700">
              {headings.map((h) => (
                <th key={h} className="px-3 py-2 text-left text-slate-500 dark:text-slate-400 font-medium">
                  {t(`previewTable.${h}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <PreviewTableRow key={row.rowIndex} row={row} />
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="btn-ghost btn-sm min-h-[44px]"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            {t('history.previous')}
          </button>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums" aria-live="polite">
            {t('history.pageOf', { page, total: totalPages })}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="btn-ghost btn-sm min-h-[44px]"
          >
            {t('history.next')}
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

function PreviewTableRow({ row }: { row: PreviewRow }) {
  const { t } = useTranslation('import');
  const { fmtDuration } = useFormatPrefs();
  const { flight } = row;
  const crew = flight.crewMembers ?? [];
  const duration = flight.isSimulator ? flight.simulatedFlightTime : flight.totalTime;

  return (
    <tr className="border-b border-slate-100 dark:border-slate-800">
      <td className="px-3 py-2 text-slate-600 dark:text-slate-400">{row.rowIndex}</td>
      <td className="px-3 py-2">
        <span className={`badge text-xs ${STATUS_BADGES[row.status]}`}>{t(`previewStatus.${row.status}`, row.status)}</span>
      </td>
      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400 min-w-[11rem]">
        {row.status === 'error' && (
          <ul className="space-y-1 text-red-600 dark:text-red-400">
            {row.errors?.map((e, i) => (
              <li key={i}>
                {e.field && <span className="font-medium">{t(`fields.${e.field}`, e.field)}: </span>}
                {e.message}
              </li>
            ))}
          </ul>
        )}
        {row.status === 'duplicate' && t('alreadyLogged')}
        {row.status === 'valid' && duration != null && fmtDuration(duration)}
      </td>
      <td className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">{flight.date || '—'}</td>
      <td className="px-3 py-2 text-slate-700 dark:text-slate-300">
        {(flight.isSimulator ? flight.fstdType : flight.aircraftReg) || '—'}
      </td>
      <td className="px-3 py-2 text-slate-700 dark:text-slate-300 whitespace-nowrap">
        {flight.isSimulator ? (
          t('simulatorSession')
        ) : (
          <>
            {flight.departureIcao || '?'}
            <ArrowRight className="w-3 h-3 inline mx-1 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            {flight.arrivalIcao || '?'}
          </>
        )}
      </td>
      <td className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
        {crew.length > 0 ? (
          crew.map((cm, i) => (
            <span key={i} className="inline-block mr-1">
              <span className="font-medium text-slate-600 dark:text-slate-300">{cm.name}</span>
              <span className="text-slate-400 dark:text-slate-500"> ({cm.role})</span>
              {i < crew.length - 1 && ', '}
            </span>
          ))
        ) : (
          <span className="text-slate-400 dark:text-slate-500">—</span>
        )}
      </td>
    </tr>
  );
}
