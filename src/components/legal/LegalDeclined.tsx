import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LogOut, TriangleAlert } from 'lucide-react';
import { useLogout } from '../../hooks/useAuth';
import type { LegalDocumentStatus } from '../../hooks/useLegal';
import { ExportCards } from '../export/ExportCards';
import { DeleteAccount } from '../profile/DeleteAccount';
import { PageHeader } from '../ui/PageWrapper';

interface LegalDeclinedProps {
  documents: LegalDocumentStatus[];
  onReview: () => void;
}

/** The only page left after declining: the exports, sign-out and account deletion. */
export function LegalDeclined({ documents, onReview }: LegalDeclinedProps) {
  const { t } = useTranslation(['legal', 'reports', 'common']);
  const navigate = useNavigate();
  const logout = useLogout();
  const noticeRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    noticeRef.current?.focus();
    window.scrollTo(0, 0);
  }, []);

  const names = documents.map((d) => t(`documents.${d.type}`)).join(', ');

  const handleLogout = async () => {
    await logout.mutateAsync();
    navigate('/login');
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-900 px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-10">
      <div className="mx-auto max-w-[960px] space-y-6">
        <section
          aria-labelledby="legal-declined"
          className="flex items-start gap-4 rounded-lg border-2 border-amber-400 bg-amber-50 p-5 dark:border-amber-600 dark:bg-amber-900/20"
        >
          <TriangleAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div className="space-y-3">
            <h2
              id="legal-declined"
              ref={noticeRef}
              tabIndex={-1}
              className="text-lg font-semibold text-amber-900 outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-amber-100"
            >
              {t('gate.declinedTitle')}
            </h2>
            <p className="text-sm text-amber-900 dark:text-amber-200">
              {t('gate.declinedBody', { documents: names })}
            </p>
            <button type="button" onClick={onReview} className="btn-primary">
              {t('gate.review')}
            </button>
          </div>
        </section>

        <div>
          <PageHeader title={t('reports:export.title')} subtitle={t('reports:export.subtitle')} />
          <ExportCards />
        </div>

        <section aria-labelledby="legal-declined-more" className="card p-6 space-y-4">
          <h2 id="legal-declined-more" className="section-title">
            {t('gate.declinedMore')}
          </h2>
          <button type="button" onClick={handleLogout} disabled={logout.isPending} className="btn-secondary">
            <LogOut className="w-4 h-4" aria-hidden="true" />
            {t('common:logout')}
          </button>
          <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
            <DeleteAccount />
          </div>
        </section>
      </div>
    </main>
  );
}
