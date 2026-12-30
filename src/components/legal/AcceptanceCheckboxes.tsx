import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { legalVersionKey, type LegalDocumentRef } from '../../hooks/useLegal';

interface AcceptanceCheckboxesProps {
  documents: LegalDocumentRef[];
  /** The `legalVersionKey` of each ticked version. */
  checked: ReadonlySet<string>;
  onChange: (key: string, checked: boolean) => void;
  /** Marks the unticked boxes after an attempt to go on without them. */
  showErrors: boolean;
}

/** One box per document. Nothing is ticked in advance. */
export function AcceptanceCheckboxes({ documents, checked, onChange, showErrors }: AcceptanceCheckboxesProps) {
  const { t } = useTranslation('legal');

  return (
    <fieldset className="space-y-3">
      <legend className="sr-only">{t('accept.legend')}</legend>
      {documents.map((doc) => {
        const { type } = doc;
        const key = legalVersionKey(doc);
        const invalid = showErrors && !checked.has(key);
        const id = `accept-${type}`;
        return (
          <div key={type}>
            <div className="flex items-start gap-3">
              <input
                id={id}
                type="checkbox"
                className="checkbox mt-0.5 shrink-0"
                checked={checked.has(key)}
                onChange={(e) => onChange(key, e.target.checked)}
                aria-invalid={invalid}
                aria-describedby={
                  [invalid && `${id}-error`, type === 'privacy' && `${id}-note`].filter(Boolean).join(' ') || undefined
                }
              />
              <label htmlFor={id} className="text-sm text-slate-700 dark:text-slate-300">
                <Trans
                  t={t}
                  i18nKey={`accept.${type}`}
                  components={{
                    doc: <Link to={`/legal/${type}`} target="_blank" rel="noopener" className="link" />,
                  }}
                />
              </label>
            </div>
            {invalid && (
              <p id={`${id}-error`} className="form-error ml-8">
                {t(`accept.${type}Required`)}
              </p>
            )}
            {type === 'privacy' && (
              <p id={`${id}-note`} className="form-helper ml-8">
                {t('accept.privacyNote')}
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}
