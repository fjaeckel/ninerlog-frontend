import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Upload } from 'lucide-react';
import { ExportCards } from '../../components/export/ExportCards';
import { PageHeader, PageWrapper } from '../../components/ui/PageWrapper';

export default function ExportPage() {
  const { t } = useTranslation('reports');

  return (
    <PageWrapper>
      <PageHeader title={t('export.title')} subtitle={t('export.subtitle')} />

      <ExportCards>
        {/* Import Link */}
        <div className="card flex flex-col h-full">
          <Upload className="w-8 h-8 mb-3 text-blue-600 dark:text-blue-400" strokeWidth={1.5} aria-hidden="true" />
          <h3 className="font-semibold text-slate-800 dark:text-slate-100 mb-1">{t('export.importTitle')}</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
            {t('export.importDescription')}
          </p>
          <div className="flex-1" />
          <Link to="/import" className="btn-secondary w-full">
            {t('export.goToImport')}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      </ExportCards>

      <div className="mt-8 card bg-slate-50 dark:bg-slate-800/50">
        <h3 className="font-semibold text-slate-700 dark:text-slate-300 mb-2">{t('export.aboutTitle')}</h3>
        <ul className="text-sm text-slate-500 dark:text-slate-400 space-y-1.5 list-disc pl-5 marker:text-slate-300 dark:marker:text-slate-600">
          {(t('export.aboutItems', { returnObjects: true }) as string[]).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </PageWrapper>
  );
}
