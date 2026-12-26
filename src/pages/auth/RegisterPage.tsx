import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuthProviders, useRegister, useResendVerification } from '../../hooks/useAuth';
import { APP_NAME } from '../../lib/config';
import { LogoMark } from '../../components/ui/Logo';
import { PasswordStrengthMeter } from '../../components/ui/PasswordStrengthMeter';
import { RecordsPanel } from '../../components/logbook/RecordsPanel';
import { AcceptanceCheckboxes } from '../../components/legal/AcceptanceCheckboxes';
import { useLegalOverview, useRefreshLegalOverview, type LegalDocumentType } from '../../hooks/useLegal';
import { extractApiCode, extractApiError, extractApiStatus } from '../../lib/errors';
import { supportedLanguages, languageNames } from '../../i18n';
import { PASSWORD_ISSUE_KEYS, passwordIssue } from '../../lib/passwordStrength';

// Messages are translation keys, resolved with `t` at render time — the schema
// is built once, outside the component, so it cannot capture a stale language.
const registerSchema = z
  .object({
    name: z
      .string()
      .min(1, 'auth:register.nameRequired')
      .max(255, 'auth:register.nameMaxLength'),
    email: z.string().email('auth:register.invalidEmail'),
    // Mirrors the API's password policy; the server rejects the same set.
    password: z.string().superRefine((value, ctx) => {
      const issue = passwordIssue(value);
      if (issue) {
        ctx.addIssue({
          code: 'custom',
          message: `auth:register.${PASSWORD_ISSUE_KEYS[issue]}`,
        });
      }
    }),
    confirmPassword: z.string(),
    language: z.enum(supportedLanguages),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'auth:register.passwordsNoMatch',
    path: ['confirmPassword'],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const { t, i18n } = useTranslation(['auth', 'legal']);
  const navigate = useNavigate();
  const registerMutation = useRegister();
  const resendMutation = useResendVerification();
  const [error, setError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [loginReadyEmail, setLoginReadyEmail] = useState<string | null>(null);
  const [resentNotice, setResentNotice] = useState(false);
  const [closedByServer, setClosedByServer] = useState(false);

  // Self-service registration does not exist in OIDC mode — accounts are
  // provisioned by the identity provider on first sign-in.
  const providers = useAuthProviders();
  useEffect(() => {
    if (providers.data?.mode === 'oidc') navigate('/login', { replace: true });
  }, [providers.data, navigate]);
  const registrationClosed =
    closedByServer || (providers.data?.mode === 'local' && providers.data.registrationEnabled === false);

  const detectedLanguage =
    supportedLanguages.find(
      (l) => i18n.language === l || i18n.language.startsWith(l),
    ) ?? 'en';

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      language: detectedLanguage,
    },
  });

  const legal = useLegalOverview();
  const refreshLegal = useRefreshLegalOverview();
  const legalDocuments = legal.data?.documents ?? [];
  const [accepted, setAccepted] = useState<ReadonlySet<LegalDocumentType>>(new Set());
  const [showAcceptErrors, setShowAcceptErrors] = useState(false);

  const languageField = register('language');
  // Drives the live strength meter as the user types.
  const passwordValue = useWatch({ control, name: 'password' }) ?? '';

  const onSubmit = async (data: RegisterFormData) => {
    try {
      setError(null);
      setResentNotice(false);
      if (legalDocuments.some((d) => !accepted.has(d.type))) {
        setShowAcceptErrors(true);
        return;
      }
      const response = await registerMutation.mutateAsync({
        email: data.email,
        password: data.password,
        name: data.name,
        preferredLocale: data.language,
        ...(legalDocuments.length > 0 && { acceptedDocuments: legalDocuments }),
      });

      if (response.verificationRequired) {
        setLoginReadyEmail(null);
        setRegisteredEmail(response.email ?? data.email);
      } else {
        setRegisteredEmail(null);
        setLoginReadyEmail(response.email ?? data.email);
      }
    } catch (err: unknown) {
      const status = extractApiStatus(err);
      if (extractApiCode(err) === 'registration_disabled') {
        setClosedByServer(true);
      } else if (extractApiCode(err) === 'legal_acceptance_required') {
        setAccepted(new Set());
        await refreshLegal();
        setError(t('legal:gate.outdated'));
      } else if (status === 409) {
        setError(t('auth:register.emailExists'));
      } else {
        setError(extractApiError(err, t('auth:register.registrationFailed')));
      }
    }
  };

  const handleResend = async () => {
    if (!registeredEmail) return;
    try {
      await resendMutation.mutateAsync(registeredEmail);
      setResentNotice(true);
    } catch {
      // Endpoint always returns 204 — but be safe.
      setResentNotice(true);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-slate-50 dark:bg-slate-900 px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(60rem 36rem at 50% -10%, rgba(37,99,235,0.18), transparent 60%), radial-gradient(40rem 28rem at 100% 110%, rgba(30,58,95,0.20), transparent 60%)',
        }}
      />
      <div className="relative w-full max-w-[400px] space-y-6">
        {/* Logo & Tagline */}
        <div className="text-center">
          <div className="inline-flex items-center justify-center mb-3">
            <LogoMark size={64} className="drop-shadow-md" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-gradient-brand">{APP_NAME}</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            {t('auth:register.tagline')}
          </p>
        </div>

        {providers.isPending ? (
          <div className="card p-6">
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
              {t('auth:login.checkingSignInOptions')}
            </p>
          </div>
        ) : registrationClosed ? (
          <div className="card p-6 space-y-4" data-testid="registration-closed-view">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t('auth:register.closed.title')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('auth:register.closed.description')}
            </p>
            <Link to="/login" className="btn-primary w-full inline-flex justify-center">
              {t('auth:register.logIn')}
            </Link>
          </div>
        ) : registeredEmail ? (
          <div className="card p-6 space-y-4" data-testid="check-email-view">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t('auth:register.checkYourEmail.title')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('auth:register.checkYourEmail.description', { email: registeredEmail })}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('auth:register.checkYourEmail.retentionNotice')}
            </p>
            {resentNotice && (
              <div className="bg-green-50 border border-green-200 text-green-700 dark:bg-green-900/20 dark:border-green-800 dark:text-green-400 px-4 py-3 rounded-lg text-sm">
                {t('auth:register.checkYourEmail.resent')}
              </div>
            )}
            <button
              type="button"
              onClick={handleResend}
              disabled={resendMutation.isPending}
              className="btn-secondary w-full"
            >
              {t('auth:register.checkYourEmail.resend')}
            </button>
            <p className="text-center text-sm text-slate-500 dark:text-slate-400">
              <Link
                to="/login"
                className="link"
              >
                {t('auth:register.logIn')}
              </Link>
            </p>
          </div>
        ) : loginReadyEmail ? (
          <div className="card p-6 space-y-4" data-testid="login-ready-view">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {t('auth:register.accountReady.title')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t('auth:register.accountReady.description', { email: loginReadyEmail })}
            </p>
            <button
              type="button"
              onClick={() => navigate('/login', { state: { email: loginReadyEmail } })}
              className="btn-primary w-full"
            >
              {t('auth:register.accountReady.logInNow')}
            </button>
          </div>
        ) : (
          <form
          className="card p-6 space-y-5"
          onSubmit={handleSubmit(onSubmit)}
        >
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-400 px-4 py-3 rounded-lg text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="name" className="form-label">
              {t('auth:register.fullName')} <span className="text-red-500">*</span>
            </label>
            <input
              {...register('name')}
              type="text"
              id="name"
              autoComplete="name"
              className={`input ${errors.name ? 'input-error' : ''}`}
              placeholder={t('register.namePlaceholder')}
            />
            {errors.name && <p className="form-error">{t(errors.name.message ?? '')}</p>}
          </div>

          <div>
            <label htmlFor="email" className="form-label">
              {t('auth:register.email')} <span className="text-red-500">*</span>
            </label>
            <input
              {...register('email')}
              type="email"
              id="email"
              autoComplete="email"
              className={`input ${errors.email ? 'input-error' : ''}`}
              placeholder="pilot@example.com"
            />
            {errors.email && <p className="form-error">{t(errors.email.message ?? '')}</p>}
          </div>

          <div>
            <label htmlFor="password" className="form-label">
              {t('auth:register.password')} <span className="text-red-500">*</span>
            </label>
            <input
              {...register('password')}
              type="password"
              id="password"
              autoComplete="new-password"
              aria-describedby="password-strength"
              className={`input ${errors.password ? 'input-error' : ''}`}
              placeholder="••••••••••••"
            />
            {errors.password && (
              <p className="form-error">{t(errors.password.message ?? '')}</p>
            )}
            {/* The meter lists the rules once typing starts, so the static hint
                is only needed while the field is still empty. */}
            {passwordValue ? (
              <PasswordStrengthMeter id="password-strength" password={passwordValue} />
            ) : (
              <p className="form-helper" id="password-strength">
                {t('auth:register.passwordHint')}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="confirmPassword" className="form-label">
              {t('auth:register.confirmPassword')} <span className="text-red-500">*</span>
            </label>
            <input
              {...register('confirmPassword')}
              type="password"
              id="confirmPassword"
              autoComplete="new-password"
              className={`input ${errors.confirmPassword ? 'input-error' : ''}`}
              placeholder="••••••••••••"
            />
            {errors.confirmPassword && (
              <p className="form-error">{t(errors.confirmPassword.message ?? '')}</p>
            )}
          </div>

          <div>
            <label htmlFor="language" className="form-label">
              {t('auth:register.language')}
            </label>
            <select
              {...languageField}
              id="language"
              className="input"
              onChange={(e) => {
                languageField.onChange(e);
                void i18n.changeLanguage(e.target.value);
              }}
            >
              {supportedLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {languageNames[lang]}
                </option>
              ))}
            </select>
            <p className="form-helper">{t('auth:register.languageHint')}</p>
          </div>

          <RecordsPanel />

          {legalDocuments.length > 0 && (
            <AcceptanceCheckboxes
              documents={legalDocuments}
              checked={accepted}
              onChange={(type, value) =>
                setAccepted((prev) => {
                  const next = new Set(prev);
                  if (value) next.add(type);
                  else next.delete(type);
                  return next;
                })
              }
              showErrors={showAcceptErrors}
            />
          )}

          <button
            type="submit"
            disabled={isSubmitting || registerMutation.isPending}
            className="btn-primary w-full btn-lg"
          >
            {isSubmitting || registerMutation.isPending ? t('auth:register.creatingAccount') : t('auth:register.createAccount')}
          </button>

          <p className="text-center text-sm text-slate-500 dark:text-slate-400">
            {t('auth:register.haveAccount')}{' '}
            <Link
              to="/login"
              className="link"
            >
              {t('auth:register.logIn')}
            </Link>
          </p>
        </form>
        )}
      </div>
    </div>
  );
}
