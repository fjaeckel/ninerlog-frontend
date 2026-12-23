import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';
import { FormModal } from '../ui/FormModal';
import { MergeForm } from './MergeForm';
import { useContactMergeSuggestions } from '../../hooks/useContacts';
import { extractApiError } from '../../lib/errors';
import type { ContactMergeSuggestion } from '../../types/api';

const pairKey = (s: ContactMergeSuggestion) => [s.target.id, s.source.id].sort().join(':');

/** Walks through likely duplicates one pair at a time. */
export function DuplicatesWizard({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('people');
  const suggestions = useContactMergeSuggestions();
  // Pairs already answered in this session of the dialog.
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const [merged, setMerged] = useState(0);
  const [rewriteInstructorNames, setRewriteInstructorNames] = useState(true);

  const open = (suggestions.data ?? []).filter((s) => !answered.has(pairKey(s)));
  const current = open[0];

  const answer = (s: ContactMergeSuggestion) => setAnswered((prev) => new Set(prev).add(pairKey(s)));

  const offline = suggestions.isPending && suggestions.fetchStatus === 'paused';
  const step = suggestions.isFetching ? 'loading' : current ? pairKey(current) : 'end';

  // Each step replaces the focused button; focus stays in the dialog.
  const stepRef = useRef<HTMLDivElement>(null);
  const questionRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    (questionRef.current ?? stepRef.current)?.focus();
  }, [step]);

  let content;
  if (offline) {
    content = <p role="status" className="text-sm text-slate-600 dark:text-slate-300">{t('duplicates.offline')}</p>;
  } else if (suggestions.isFetching) {
    content = <p className="text-sm text-slate-600 dark:text-slate-300">{t('duplicates.loading')}</p>;
  } else if (suggestions.isError) {
    content = (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {extractApiError(suggestions.error, t('duplicates.failed'))}
        </p>
        <button type="button" onClick={() => suggestions.refetch()} className="btn-ghost btn-sm">
          {t('merge.retry')}
        </button>
      </div>
    );
  } else if (!current) {
    content = (
      <div className="text-center py-4">
        <CheckCircle2 className="w-8 h-8 mx-auto mb-3 text-green-600 dark:text-green-400" aria-hidden="true" />
        <p role="status" className="text-sm text-slate-700 dark:text-slate-300 mb-4">
          {merged > 0
            ? t('duplicates.finished', { count: merged })
            : answered.size > 0
              ? t('duplicates.nothingLeft')
              : t('duplicates.none')}
        </p>
        <button type="button" onClick={onClose} className="btn-primary">
          {t('duplicates.close')}
        </button>
      </div>
    );
  } else {
    content = (
      <>
        <div className="mb-4">
          <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
            {t('duplicates.remaining', { count: open.length })}
          </p>
          <p
            ref={questionRef}
            tabIndex={-1}
            className="text-sm font-medium text-slate-800 dark:text-slate-200 mt-1 focus:outline-none"
          >
            {t('duplicates.question', { first: current.target.name, second: current.source.name })}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t(`duplicates.reason.${current.reason}`)}</p>
        </div>
        <MergeForm
          key={pairKey(current)}
          contacts={[current.target, current.source]}
          initialTargetId={current.target.id}
          rewriteInstructorNames={rewriteInstructorNames}
          onRewriteInstructorNamesChange={setRewriteInstructorNames}
          dismissLabel={t('duplicates.differentPeople')}
          onDismiss={() => answer(current)}
          onMerged={() => {
            answer(current);
            setMerged((n) => n + 1);
          }}
        />
      </>
    );
  }

  return (
    <FormModal open onClose={onClose} title={t('duplicates.title')}>
      <div ref={stepRef} tabIndex={-1} className="focus:outline-none">
        {content}
      </div>
    </FormModal>
  );
}
