import { useTranslation } from 'react-i18next';
import { Minus, PencilLine, Plus, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { LegalDocumentChanges } from '../../hooks/useLegal';

type LegalChange = LegalDocumentChanges['changes'][number];

const KINDS: Record<LegalChange['kind'], { icon: LucideIcon; border: string; label: string }> = {
  added: {
    icon: Plus,
    border: 'border-green-500 dark:border-green-500',
    label: 'text-green-700 dark:text-green-400',
  },
  removed: {
    icon: Minus,
    border: 'border-red-500 dark:border-red-500',
    label: 'text-red-700 dark:text-red-400',
  },
  changed: {
    icon: PencilLine,
    border: 'border-blue-500 dark:border-blue-500',
    label: 'text-blue-700 dark:text-blue-400',
  },
};

/** Consecutive changes under the same heading. */
function bySection(changes: LegalChange[]): { section: string; changes: LegalChange[] }[] {
  const groups: { section: string; changes: LegalChange[] }[] = [];
  for (const change of changes) {
    const last = groups[groups.length - 1];
    if (last && last.section === change.section) last.changes.push(change);
    else groups.push({ section: change.section, changes: [change] });
  }
  return groups;
}

/** The differences between two versions, section by section and word by word. */
export function LegalChanges({ diff }: { diff: LegalDocumentChanges }) {
  const { t } = useTranslation('legal');

  if (diff.changes.length === 0) {
    return <p className="text-sm text-slate-600 dark:text-slate-300">{t('changes.none')}</p>;
  }

  return (
    <div lang={diff.language} className="space-y-5">
      {bySection(diff.changes).map((group, i) => (
        <section key={i} className="space-y-3">
          {group.section && (
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{group.section}</h4>
          )}
          {group.changes.map((change, j) => (
            <Change key={j} change={change} />
          ))}
        </section>
      ))}
    </div>
  );
}

function Change({ change }: { change: LegalChange }) {
  const { t } = useTranslation('legal');
  const { icon: Icon, border, label } = KINDS[change.kind];

  return (
    <div className={cn('border-l-4 pl-3', border)}>
      <p className={cn('flex items-center gap-1 text-xs font-semibold', label)}>
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
        {t(`changes.${change.kind}`)}
      </p>
      <p className="mt-1 text-sm text-slate-700 dark:text-slate-300 break-words">
        {change.segments.map((segment, i) => {
          if (segment.kind === 'added') {
            return (
              <ins key={i} className="bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200 underline decoration-green-600 dark:decoration-green-400">
                {segment.text}
              </ins>
            );
          }
          if (segment.kind === 'removed') {
            return (
              <del key={i} className="bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200 line-through decoration-red-600 dark:decoration-red-400">
                {segment.text}
              </del>
            );
          }
          return <span key={i}>{segment.text}</span>;
        })}
      </p>
    </div>
  );
}
