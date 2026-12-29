import type { ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Database, HardDrive, Info, MonitorSmartphone, Users, type LucideIcon } from 'lucide-react';
import { LegalLinks } from '../../components/legal/LegalLinks';
import { PageHeader, PageWrapper } from '../../components/ui/PageWrapper';
import { useBackupProviders } from '../../hooks/useBackups';
import { useLegalOverview } from '../../hooks/useLegal';
import { extractApiStatus } from '../../lib/errors';

const COPIES = ['json', 'cloud', 'csv', 'pdf', 'files'] as const;

/** What NinerLog stores, where, for how long, and how to keep a copy of one's own. */
export default function YourDataPage() {
  const { t } = useTranslation('legal');
  const overview = useLegalOverview();
  const retention = overview.data?.retention;
  const documents = overview.data?.documents ?? [];
  const cloudBackupsOff = extractApiStatus(useBackupProviders().error) === 503;

  const hours = (count: number) => t('data.hours', { count });
  const days = (count: number) => t('data.days', { count });

  const periods: { data: string; period: ReactNode }[] = [
    { data: t('data.keep.logbook'), period: t('data.keep.untilDeleted') },
    { data: t('data.keep.history'), period: t('data.keep.untilAccount') },
    { data: t('data.keep.account'), period: t('data.keep.untilAccount') },
    ...(retention
      ? [
          {
            data: t('data.keep.sessions'),
            period: t('data.keep.sessionsPeriod', { duration: hours(retention.endedSessionHours) }),
          },
          { data: t('data.keep.emails'), period: hours(retention.emailEventHours) },
          { data: t('data.keep.markers'), period: days(retention.deletionMarkerDays) },
          ...(retention.unverifiedAccountDays !== undefined
            ? [{ data: t('data.keep.unverified'), period: days(retention.unverifiedAccountDays) }]
            : []),
        ]
      : []),
    ...(documents.length > 0 ? [{ data: t('data.keep.acceptances'), period: t('data.keep.untilAccount') }] : []),
    {
      data: t('data.keep.operator'),
      period: documents.some((d) => d.type === 'privacy') ? (
        <Trans
          t={t}
          i18nKey="data.keep.operatorPolicy"
          components={{ doc: <Link to="/legal/privacy" className="link" /> }}
        />
      ) : (
        t('data.keep.operatorPeriod')
      ),
    },
  ];

  return (
    <PageWrapper>
      <PageHeader title={t('data.title')} subtitle={t('data.subtitle')} />

      <div className="space-y-6">
        <section aria-labelledby="data-copy" className="card">
          <h2 id="data-copy" className="section-title">{t('data.copyTitle')}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('data.copyIntro')}</p>
          <ul className="mt-4 divide-y divide-slate-200 dark:divide-slate-700">
            {COPIES.map((copy) => (
              <li key={copy} className="py-3 grid gap-1 md:grid-cols-[12rem_1fr_16rem] md:gap-4 text-sm">
                <span className="font-medium text-slate-800 dark:text-slate-100">{t(`data.copies.${copy}.name`)}</span>
                <span className="text-slate-600 dark:text-slate-300">
                  <span className="sr-only">{t('data.colContains')}: </span>
                  {t(`data.copies.${copy}.contains`)}
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">{t('data.colRestore')}</span>
                  {copy === 'cloud' && cloudBackupsOff ? t('data.copies.cloud.off') : t(`data.copies.${copy}.restore`)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/export" className="btn-primary">{t('data.goExport')}</Link>
            {!cloudBackupsOff && (
              <Link to="/profile" state={{ tab: 'backups' }} className="btn-secondary">{t('data.goBackups')}</Link>
            )}
            <Link to="/import" className="btn-secondary">{t('data.goImport')}</Link>
          </div>
          <p className="mt-4 flex gap-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 px-4 py-3 text-sm text-blue-900 dark:text-blue-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            {t('data.ownDuty')}
          </p>
        </section>

        <section aria-labelledby="data-where" className="card">
          <h2 id="data-where" className="section-title mb-4">{t('data.whereTitle')}</h2>
          <dl className="grid gap-5 sm:grid-cols-2">
            <Place icon={Database} title={t('data.whereServer')}>{t('data.whereServerBody')}</Place>
            <Place icon={MonitorSmartphone} title={t('data.whereDevice')}>{t('data.whereDeviceBody')}</Place>
            <Place icon={HardDrive} title={t('data.whereOwn')}>{t('data.whereOwnBody')}</Place>
            <Place icon={Users} title={t('data.whereOthers')}>{t('data.whereOthersBody')}</Place>
          </dl>
        </section>

        <section aria-labelledby="data-keep" className="card">
          <h2 id="data-keep" className="section-title mb-2">{t('data.keepTitle')}</h2>
          <dl className="divide-y divide-slate-200 dark:divide-slate-700">
            {periods.map((row) => (
              <div key={row.data} className="py-3 grid gap-1 md:grid-cols-[1fr_16rem] md:gap-4 text-sm">
                <dt className="text-slate-600 dark:text-slate-300">{row.data}</dt>
                <dd className="font-medium text-slate-800 dark:text-slate-100">{row.period}</dd>
              </div>
            ))}
          </dl>
          {overview.isError && (
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t('data.retentionFailed')}</p>
          )}
        </section>

        <section aria-labelledby="data-control" className="card">
          <h2 id="data-control" className="section-title">{t('data.controlTitle')}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('data.controlBody')}</p>
          <Link to="/profile" state={{ tab: 'data' }} className="btn-secondary mt-4">{t('data.goSecurity')}</Link>
        </section>

        <LegalLinks />
      </div>
    </PageWrapper>
  );
}

function Place({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="w-5 h-5 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
      <div>
        <dt className="text-sm font-medium text-slate-800 dark:text-slate-100">{title}</dt>
        <dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">{children}</dd>
      </div>
    </div>
  );
}
