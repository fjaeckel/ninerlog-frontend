import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrentUser, useUpdateHomeAirport } from '../../hooks/useProfile';
import { useAirport } from '../../hooks/useMaps';
import { AirportInput } from '../flights/AirportInput';
import { extractApiCode, extractApiError, extractApiStatus } from '../../lib/errors';

/** Settings → home airport: overrides the most-visited airport as the Reports home base. */
export function HomeAirportSection() {
  const { t } = useTranslation('settings');
  const { data: me } = useCurrentUser();
  const update = useUpdateHomeAirport();
  const stored = me?.homeAirport ?? '';
  const [code, setCode] = useState(stored);
  const [seen, setSeen] = useState(stored);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const { data: storedAirport } = useAirport(stored, stored !== '');

  if (seen !== stored) {
    setSeen(stored);
    setCode(stored);
  }

  const trimmed = code.trim().toUpperCase();
  const dirty = trimmed !== stored;
  const notACode = /\s/.test(trimmed);

  const save = async (next: string) => {
    setMessage(null);
    try {
      const updated = await update.mutateAsync(next);
      setCode(updated.homeAirport ?? '');
      setMessage({ text: next === '' ? t('homeAirport.cleared') : t('homeAirport.saved'), ok: true });
    } catch (err) {
      setMessage({
        text:
          extractApiCode(err) === 'unknown_airport' || extractApiStatus(err) === 400
            ? t('homeAirport.unknown')
            : extractApiError(err, t('homeAirport.failed')),
        ok: false,
      });
    }
  };

  return (
    <div className="card" data-testid="home-airport-section">
      <h2 className="section-title mb-4">{t('homeAirport.title')}</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">{t('homeAirport.description')}</p>
      <label htmlFor="homeAirport" className="form-label">
        {t('homeAirport.label')}
      </label>
      <form
        className="flex flex-wrap items-start gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (dirty && !notACode) void save(trimmed);
        }}
      >
        <AirportInput
          id="homeAirport"
          value={code}
          onChange={(v) => {
            setCode(v);
            setMessage(null);
          }}
          placeholder={t('homeAirport.placeholder')}
          invalid={message?.ok === false}
          maxLength={16}
          className="min-w-0 flex-1 basis-48"
        />
        <div className="flex gap-2">
          <button type="submit" className="btn-primary" disabled={!dirty || notACode || update.isPending}>
            {t('homeAirport.save')}
          </button>
          {stored !== '' && (
            <button
              type="button"
              className="btn-secondary"
              disabled={update.isPending}
              onClick={() => void save('')}
            >
              {t('homeAirport.clear')}
            </button>
          )}
        </div>
      </form>
      {notACode && <p className="form-helper">{t('homeAirport.pickFromList')}</p>}
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        {stored === ''
          ? t('homeAirport.automatic')
          : storedAirport?.name
            ? t('homeAirport.current', { code: stored, name: storedAirport.name })
            : t('homeAirport.currentCode', { code: stored })}
      </p>
      {message && (
        <p className={message.ok ? 'mt-2 text-sm text-green-600 dark:text-green-400' : 'form-error'}>{message.text}</p>
      )}
    </div>
  );
}
