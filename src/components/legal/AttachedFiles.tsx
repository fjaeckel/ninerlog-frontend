import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download } from 'lucide-react';
import { useCredentials } from '../../hooks/useCredentials';
import {
  documentFilesQuery,
  useDownloadDocumentFile,
  type DocumentFile,
  type DocumentSubject,
} from '../../hooks/useDocumentFiles';
import { useLicenses } from '../../hooks/useLicenses';
import { extractApiStatus } from '../../lib/errors';

interface Owner {
  subject: DocumentSubject;
  id: string;
  label: string;
}

/** Every file attached to a licence or credential, one download each. Renders nothing when there are none. */
export function AttachedFiles() {
  const { t } = useTranslation(['legal', 'credentials']);
  const licenses = useLicenses();
  const credentials = useCredentials();

  const owners: Owner[] = [
    ...(licenses.data ?? []).map((l) => ({
      subject: 'license' as const,
      id: l.id,
      label: `${l.regulatoryAuthority} ${l.licenseType}`,
    })),
    ...(credentials.data ?? []).map((c) => ({
      subject: 'credential' as const,
      id: c.id,
      label: t(`credentials:types.${c.credentialType}`, { defaultValue: c.credentialType.replace(/_/g, ' ') }),
    })),
  ];
  const lists = useQueries({ queries: owners.map((o) => documentFilesQuery(o.subject, o.id)) });

  const rows = owners.flatMap((owner, i) => (lists[i].data ?? []).map((file) => ({ owner, file })));
  // 403: the server has attached files switched off.
  const failed =
    licenses.isError || credentials.isError || lists.some((l) => l.isError && extractApiStatus(l.error) !== 403);
  if (rows.length === 0 && !failed) return null;

  return (
    <section aria-labelledby="attached-files" className="card mt-4">
      <h2 id="attached-files" className="section-title">{t('files.title')}</h2>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('files.intro')}</p>
      {rows.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-700">
          {rows.map(({ owner, file }) => (
            <FileRow key={file.id} owner={owner} file={file} />
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-400">{t('files.listFailed')}</p>
      )}
    </section>
  );
}

function FileRow({ owner, file }: { owner: Owner; file: DocumentFile }) {
  const { t } = useTranslation('legal');
  const download = useDownloadDocumentFile(owner.subject, owner.id);
  const name = file.caption || file.filename || t('files.unnamed');

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-800 dark:text-slate-100">{name}</p>
        <p className="text-slate-500 dark:text-slate-400">{owner.label}</p>
        {download.isError && <p className="text-red-600 dark:text-red-400">{t('files.downloadFailed')}</p>}
      </div>
      <button
        type="button"
        onClick={() => download.mutate(file)}
        disabled={download.isPending}
        aria-label={t('files.download', { name })}
        className="btn-secondary btn-sm min-h-11"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        {t('files.downloadShort')}
      </button>
    </li>
  );
}
