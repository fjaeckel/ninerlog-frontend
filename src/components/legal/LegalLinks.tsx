import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { cn } from '../../lib/cn';
import { useLegalOverview } from '../../hooks/useLegal';

interface LegalLinksProps {
  className?: string;
  /** Keeps the current page open, for pages that hold unsaved input. */
  newTab?: boolean;
}

/** Links to the operator's documents. Renders nothing when there are none. */
export function LegalLinks({ className, newTab = false }: LegalLinksProps) {
  const { t } = useTranslation('legal');
  const { data } = useLegalOverview();
  const documents = data?.documents ?? [];
  if (documents.length === 0) return null;

  return (
    <nav aria-label={t('links.label')} className={cn('flex flex-wrap justify-center gap-x-4 text-sm', className)}>
      {documents.map(({ type }) => (
        <Link key={type} to={`/legal/${type}`} className="link" {...(newTab && { target: '_blank', rel: 'noopener' })}>
          {t(`documents.${type}`)}
        </Link>
      ))}
    </nav>
  );
}
