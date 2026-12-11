import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus, Trash2 } from 'lucide-react';
import {
  useCreateLicencePrivilege,
  useDeleteLicencePrivileges,
  useLicencePrivileges,
} from '../../hooks/useLicencePrivileges';
import { useFormatPrefs } from '../../hooks/useFormatPrefs';
import { extractApiError } from '../../lib/errors';

interface ULPassengerAuthorisationProps {
  licenseId: string;
  /** Whether the licence holds an ULTRALIGHT rating. */
  hasULRating: boolean;
}

/** The German UL passenger authorisation (LuftPersV §84a) of a licence. */
export function ULPassengerAuthorisation({ licenseId, hasULRating }: ULPassengerAuthorisationProps) {
  const { t } = useTranslation('licenses');
  const { fmtDate } = useFormatPrefs();
  const { data: privileges, isError } = useLicencePrivileges(licenseId);
  const create = useCreateLicencePrivilege();
  const remove = useDeleteLicencePrivileges();
  const [adding, setAdding] = useState(false);
  const [issuedOn, setIssuedOn] = useState('');
  const [error, setError] = useState<string | null>(null);
  const dateId = useId();

  if (!privileges || isError) return null;
  const held = privileges.filter((p) => p.kind === 'UL_PASSENGER_AUTH');
  if (held.length === 0 && !hasULRating) return null;

  const handleSave = async () => {
    try {
      setError(null);
      await create.mutateAsync({
        licenseId,
        data: { kind: 'UL_PASSENGER_AUTH', ...(issuedOn ? { issuedOn } : {}) },
      });
      setAdding(false);
      setIssuedOn('');
    } catch (err) {
      setError(extractApiError(err, t('passengerAuth.failedToSave')));
    }
  };

  const handleRemove = async () => {
    try {
      setError(null);
      await remove.mutateAsync({ licenseId, privilegeIds: held.map((p) => p.id) });
    } catch (err) {
      setError(extractApiError(err, t('passengerAuth.failedToRemove')));
    }
  };

  const issued = held.find((p) => p.issuedOn)?.issuedOn;

  return (
    <div className="mt-3 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-2" data-testid="ul-passenger-auth">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 text-sm">
          <p className="font-medium text-slate-700 dark:text-slate-200">{t('passengerAuth.title')}</p>
          {held.length > 0 ? (
            <p className="text-xs text-green-700 dark:text-green-400 inline-flex items-center gap-1">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {issued ? t('passengerAuth.recordedSince', { date: fmtDate(issued) }) : t('passengerAuth.recorded')}
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('passengerAuth.hint')}</p>
          )}
        </div>
        {held.length > 0 ? (
          <button
            type="button"
            onClick={handleRemove}
            disabled={remove.isPending}
            className="btn-ghost btn-sm shrink-0 min-w-[44px] min-h-[44px] px-0 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
            title={t('passengerAuth.remove')}
            aria-label={t('passengerAuth.remove')}
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          !adding && (
            <button type="button" onClick={() => setAdding(true)} className="btn-ghost btn-sm shrink-0 min-h-[44px] text-xs">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              {t('passengerAuth.add')}
            </button>
          )
        )}
      </div>
      {adding && held.length === 0 && (
        <div className="mt-2 space-y-2">
          <div className="sm:max-w-xs">
            <label htmlFor={dateId} className="text-xs text-slate-500 dark:text-slate-400">
              {t('passengerAuth.issuedOn')}
            </label>
            <input
              id={dateId}
              type="date"
              value={issuedOn}
              onChange={(e) => setIssuedOn(e.target.value)}
              className="input input-sm mt-0.5"
            />
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={handleSave} disabled={create.isPending} className="btn-primary btn-sm text-xs">
              {create.isPending ? t('common:saving') : t('common:save')}
            </button>
            <button type="button" onClick={() => setAdding(false)} className="btn-secondary btn-sm text-xs">
              {t('common:cancel')}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
