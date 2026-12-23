import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Lock, Plane } from 'lucide-react';
import { FormModal } from '../ui/FormModal';
import { useContactMergePreview, useMergeContacts } from '../../hooks/useContacts';
import { extractApiError } from '../../lib/errors';
import type { Contact } from '../../types/api';

interface MergePeopleModalProps {
  /** The selected people, at least two. */
  contacts: Contact[];
  onClose: () => void;
  onMerged: (name: string) => void;
}

/** The contact with the longest name. */
const fullestName = (contacts: Contact[]) =>
  contacts.reduce((best, c) => (c.name.length > best.name.length ? c : best));

/** Picks the name to keep, previews the outcome and merges. */
export function MergePeopleModal({ contacts, onClose, onMerged }: MergePeopleModalProps) {
  const { t } = useTranslation('people');
  // Fixed for the life of the dialog.
  const [people] = useState(contacts);
  const [targetId, setTargetId] = useState(() => fullestName(contacts).id);
  const [rewriteInstructorNames, setRewriteInstructorNames] = useState(true);

  const request = {
    targetId,
    sourceIds: people.filter((c) => c.id !== targetId).map((c) => c.id),
    rewriteInstructorNames,
  };
  const preview = useContactMergePreview(request);
  const merge = useMergeContacts();
  const ready = preview.isSuccess && !preview.isFetching;

  const handleMerge = async () => {
    try {
      const result = await merge.mutateAsync(request);
      onMerged(result.contact.name);
    } catch {
      // Shown from merge.error.
    }
  };

  return (
    <FormModal open onClose={onClose} title={t('merge.title')}>
      <fieldset disabled={merge.isPending}>
        <legend className="form-label">{t('merge.keepName')}</legend>
        <div className="divide-y divide-slate-100 dark:divide-slate-700">
          {people.map((c) => (
            <label key={c.id} className="flex items-center gap-3 min-h-[44px] py-2 cursor-pointer">
              <input
                type="radio"
                name="merge-target"
                value={c.id}
                checked={c.id === targetId}
                onChange={() => setTargetId(c.id)}
                className="h-5 w-5 shrink-0 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:bg-slate-800"
              />
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{c.name}</span>
                <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                  {[c.email, c.phone, c.notes].filter(Boolean).join(' · ') || t('noDetails')}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className="form-helper">{t('merge.explain')}</p>

        <label className="flex items-start gap-3 mt-2 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={rewriteInstructorNames}
            onChange={(e) => setRewriteInstructorNames(e.target.checked)}
            className="checkbox"
          />
          <span>
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-300">{t('merge.instructorNames')}</span>
            <span className="block text-xs text-slate-500 dark:text-slate-400">{t('merge.instructorNamesHint')}</span>
          </span>
        </label>
      </fieldset>

      <section
        aria-live="polite"
        className="mt-4 rounded-lg p-4 text-sm bg-slate-50 text-slate-700 dark:bg-slate-900/50 dark:text-slate-300"
      >
        <h3 className="font-medium mb-2">{t('merge.previewTitle')}</h3>
        {preview.isError && !preview.isFetching ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-red-600 dark:text-red-400">{extractApiError(preview.error, t('merge.previewFailed'))}</p>
            <button type="button" onClick={() => preview.refetch()} className="btn-ghost btn-sm">
              {t('merge.retry')}
            </button>
          </div>
        ) : !ready ? (
          <p>{t('merge.previewLoading')}</p>
        ) : (
          <ul className="space-y-2">
            <li className="flex items-start gap-2">
              <Plane className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
              {t('merge.flights', { count: preview.data.flightsUpdated })}
            </li>
            {preview.data.signedFlightsSkipped > 0 && (
              <li className="flex items-start gap-2">
                <Lock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                {t('merge.signed', { count: preview.data.signedFlightsSkipped })}
              </li>
            )}
          </ul>
        )}
      </section>

      {merge.isError && (
        <p role="alert" className="form-error">{extractApiError(merge.error, t('merge.failed'))}</p>
      )}

      <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700">
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t('merge.irreversible')}</p>
        <div className="flex gap-2">
          <button type="button" onClick={handleMerge} disabled={!ready || merge.isPending} className="btn-primary">
            {merge.isPending ? t('merge.merging') : t('merge.confirm')}
          </button>
          <button type="button" onClick={onClose} disabled={merge.isPending} className="btn-ghost">
            {t('cancel')}
          </button>
        </div>
      </div>
    </FormModal>
  );
}
