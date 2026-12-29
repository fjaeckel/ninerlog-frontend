import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import { useFormatPrefs } from '../../hooks/useFormatPrefs';
import {
  useAcceptLegalDocuments,
  useLegalChanges,
  useLegalDocument,
  type LegalDocumentStatus,
  type LegalDocumentType,
} from '../../hooks/useLegal';
import { extractApiCode } from '../../lib/errors';
import { LogoMark } from '../ui/Logo';
import { AcceptanceCheckboxes } from './AcceptanceCheckboxes';
import { LegalChanges } from './LegalChanges';
import { LegalDeclined } from './LegalDeclined';
import { LegalMarkdown } from './LegalMarkdown';

/** Asks a signed-in user to accept the given documents. Declining leaves only the export page. */
export function LegalAcceptance({ documents }: { documents: LegalDocumentStatus[] }) {
  const { t } = useTranslation('legal');
  const accept = useAcceptLegalDocuments();
  const [checked, setChecked] = useState<ReadonlySet<LegalDocumentType>>(new Set());
  const [showErrors, setShowErrors] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
    window.scrollTo(0, 0);
  }, [declined]);

  const isUpdate = documents.some((d) => d.previousVersion);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (documents.some((d) => !checked.has(d.type))) {
      setShowErrors(true);
      return;
    }
    try {
      await accept.mutateAsync(documents.map(({ type, version }) => ({ type, version })));
    } catch (err) {
      if (extractApiCode(err) === 'legal_version_outdated') {
        setChecked(new Set());
        setError(t('gate.outdated'));
      } else {
        setError(t('gate.failed'));
      }
    }
  };

  if (declined) return <LegalDeclined documents={documents} onReview={() => setDeclined(false)} />;

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-900 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-10">
      <div className="mx-auto max-w-[640px] space-y-6">
        <header className="text-center">
          <LogoMark size={40} decorative className="mx-auto mb-3 drop-shadow-sm" />
          <h1 ref={headingRef} tabIndex={-1} className="page-title outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0">
            {isUpdate ? t('gate.titleUpdate') : t('gate.title')}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {isUpdate ? t('gate.introUpdate') : t('gate.intro')}
          </p>
        </header>

        {documents.map((doc) => (
          <DocumentCard key={`${doc.type}-${doc.version}`} document={doc} />
        ))}

        <form onSubmit={handleAccept} className="card p-6 space-y-5" noValidate>
          <AcceptanceCheckboxes
            documents={documents}
            checked={checked}
            onChange={(type, value) =>
              setChecked((prev) => {
                const next = new Set(prev);
                if (value) next.add(type);
                else next.delete(type);
                return next;
              })
            }
            showErrors={showErrors}
          />
          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-400 px-4 py-3 rounded-lg text-sm"
            >
              {error}
            </div>
          )}
          <button type="submit" disabled={accept.isPending} className="btn-primary w-full btn-lg">
            {accept.isPending ? t('gate.saving') : t('gate.continue')}
          </button>
          <button type="button" onClick={() => setDeclined(true)} className="btn-secondary w-full">
            {t('gate.decline')}
          </button>
          <p className="form-helper text-center">{t('gate.declineHint')}</p>
        </form>
      </div>
    </main>
  );
}

function DocumentCard({ document: doc }: { document: LegalDocumentStatus }) {
  const { t } = useTranslation('legal');
  const { fmtDate } = useFormatPrefs();
  const changes = useLegalChanges(doc.type, doc.previousVersion, doc.version);
  const showsChanges = doc.previousVersion !== undefined && !changes.isError;

  return (
    <section aria-labelledby={`legal-${doc.type}`} className="card p-6 space-y-4">
      <div>
        <h2 id={`legal-${doc.type}`} className="section-title">
          {t(`documents.${doc.type}`)}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {doc.previousVersion
            ? t('gate.versionChange', { version: fmtDate(doc.version), previous: fmtDate(doc.previousVersion) })
            : t('version', { version: fmtDate(doc.version) })}
        </p>
      </div>

      {showsChanges && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{t('changes.title')}</h3>
          {changes.data ? (
            <LegalChanges diff={changes.data} />
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('loading')}</p>
          )}
        </div>
      )}

      <FullText document={doc} openAtFirst={!showsChanges} />
    </section>
  );
}

function FullText({ document: doc, openAtFirst }: { document: LegalDocumentStatus; openAtFirst: boolean }) {
  const { t } = useTranslation('legal');
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? openAtFirst;
  const text = useLegalDocument(doc.type, doc.version, open);
  const panelId = `legal-text-${doc.type}`;

  return (
    <div>
      <button
        type="button"
        onClick={() => setToggled(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="link inline-flex items-center gap-1 min-h-11 text-sm font-medium"
      >
        <ChevronRight className={`w-4 h-4 transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
        {open ? t('hideFullText') : t('showFullText')}
      </button>
      {open && (
        <div
          id={panelId}
          role="region"
          aria-label={t(`documents.${doc.type}`)}
          tabIndex={0}
          className="mt-2 max-h-[60vh] overflow-y-auto rounded-md border border-slate-200 dark:border-slate-700 p-4"
        >
          {text.data ? (
            <LegalMarkdown markdown={text.data.markdown} language={text.data.language} />
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {text.isError ? t('loadFailed') : t('loading')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
