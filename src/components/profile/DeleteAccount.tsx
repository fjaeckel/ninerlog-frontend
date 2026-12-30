import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuthProviders } from '../../hooks/useAuth';
import { useDeleteAccount } from '../../hooks/useProfile';
import { extractApiStatus } from '../../lib/errors';
import { useAuthStore } from '../../stores/authStore';

/** Deletes the account after a confirmation: the password, or in OIDC mode the typed-out email address. */
export function DeleteAccount() {
  const { t } = useTranslation(['settings', 'common']);
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const oidcMode = useAuthProviders().data?.mode === 'oidc';
  const deleteAccount = useDeleteAccount();
  const [confirming, setConfirming] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setError('');
    try {
      await deleteAccount.mutateAsync(oidcMode ? { confirmEmail: confirmation.trim() } : { password: confirmation });
      navigate('/login');
    } catch (err) {
      setError(extractApiStatus(err) === 429 ? t('tooManyAttempts') : t('dangerZone.deleteAccountFailed'));
    }
  };

  const handleCancel = () => {
    setConfirming(false);
    setConfirmation('');
    setError('');
  };

  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">{t('dangerZone.deleteAccountDesc')}</p>
      {!confirming ? (
        <button
          onClick={() => setConfirming(true)}
          className="btn-secondary text-red-700 dark:text-red-400 hover:bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700"
        >
          {t('dangerZone.deleteAccount')}
        </button>
      ) : (
        <div className="space-y-4 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
          <p className="text-sm font-medium text-red-800 dark:text-red-300">
            {oidcMode ? t('dangerZone.deleteAccountPromptEmail') : t('dangerZone.deleteAccountPrompt')}
          </p>
          {oidcMode ? (
            <input
              type="email"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="input"
              placeholder={user?.email || ''}
              aria-label={t('dangerZone.confirmDeletionEmail')}
            />
          ) : (
            <input
              type="password"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              className="input"
              placeholder={t('dangerZone.passwordPlaceholder')}
              aria-label={t('dangerZone.confirmDeletionPassword')}
            />
          )}
          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <div className="flex gap-3">
            <button onClick={handleDelete} disabled={!confirmation || deleteAccount.isPending} className="btn-danger">
              {deleteAccount.isPending ? t('common:deleting') : t('dangerZone.deleteAccountButton')}
            </button>
            <button onClick={handleCancel} className="btn-secondary text-sm">
              {t('common:cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
