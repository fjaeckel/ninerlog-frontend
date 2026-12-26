import { Link, Navigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { LegalChanges } from '../../components/legal/LegalChanges';
import { LegalLinks } from '../../components/legal/LegalLinks';
import { LegalMarkdown } from '../../components/legal/LegalMarkdown';
import { LogoMark } from '../../components/ui/Logo';
import { useFormatPrefs } from '../../hooks/useFormatPrefs';
import { useLegalChanges, useLegalDocument, type LegalDocumentType } from '../../hooks/useLegal';
import { extractApiStatus } from '../../lib/errors';

const TYPES: readonly string[] = ['terms', 'privacy'] satisfies LegalDocumentType[];

/** Public page of one operator document, its earlier versions and what each one changed. */
export default function LegalPage() {
  const { documentType } = useParams();
  if (!documentType || !TYPES.includes(documentType)) return <Navigate to="/" replace />;
  return <DocumentView key={documentType} type={documentType as LegalDocumentType} />;
}

function DocumentView({ type }: { type: LegalDocumentType }) {
  const { t } = useTranslation(['legal', 'common']);
  const { fmtDate } = useFormatPrefs();
  const [params, setParams] = useSearchParams();
  const document = useLegalDocument(type, params.get('version') ?? undefined);
  const doc = document.data;

  const versions = doc?.versions ?? [];
  const previous = doc ? versions[versions.indexOf(doc.version) - 1] : undefined;
  const changes = useLegalChanges(type, previous, doc?.version ?? '');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
      <div className="mx-auto max-w-[960px] space-y-6">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" className="link inline-flex items-center gap-1.5 min-h-11 text-sm">
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            {t('back')}
          </Link>
          <LogoMark size={32} decorative />
        </header>

        <main className="space-y-6">
          {doc ? (
            <>
              <div className="card p-6">
                <div className="flex flex-wrap items-end justify-between gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-700">
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {t('version', { version: fmtDate(doc.version) })}
                  </p>
                  {versions.length > 1 && (
                    <label className="text-sm text-slate-600 dark:text-slate-300">
                      <span className="form-label">{t('otherVersions')}</span>
                      <select
                        className="input"
                        value={doc.version}
                        onChange={(e) => setParams({ version: e.target.value })}
                      >
                        {[...versions].reverse().map((version) => (
                          <option key={version} value={version}>
                            {fmtDate(version)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <LegalMarkdown markdown={doc.markdown} language={doc.language} />
              </div>

              {previous && changes.data && (
                <section aria-labelledby="legal-changes" className="card p-6 space-y-4">
                  <div>
                    <h2 id="legal-changes" className="section-title">
                      {t('changes.title')}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {t('changes.since', { previous: fmtDate(previous) })}
                    </p>
                  </div>
                  <LegalChanges diff={changes.data} />
                </section>
              )}
            </>
          ) : (
            <div className="card p-6">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {!document.isError
                  ? t('loading')
                  : extractApiStatus(document.error) === 404
                    ? t('notPublished')
                    : t('loadFailed')}
              </p>
            </div>
          )}
        </main>

        <LegalLinks />
      </div>
    </div>
  );
}
