'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { loginAction } from '@/app/actions/auth.actions';
import GuestButton from '@/components/GuestButton';
import { ArrivalEntry, type ArrivalEntryProps } from '@/components/auth/ArrivalEntry';
import { AuthField } from '@/components/auth/AuthField';
import { FormError, FormNote, quietSubmitClasses, submitClasses } from '@/components/auth/FormParts';
import { useI18n } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';

type Validation = Messages['auth']['validation'];

function validateEmail(email: string, v: Validation) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : v.email;
}

function validatePassword(password: string, v: Validation) {
  return password.length > 0 ? '' : v.passwordRequired;
}

// `next` is the page that sent the visitor here (a course opened by link, or /resgatar/CODE);
// both ways in go back to it.
export function LoginForm({
  next,
  isGuest,
  passwordReset,
  accountDeleted,
  arrival,
}: {
  next: string;
  isGuest: boolean;
  passwordReset: boolean;
  accountDeleted: boolean;
  arrival: Omit<ArrivalEntryProps, 'next'>;
}) {
  // Coming to redeem a paid course: a guest account would lose it, so no guest button here.
  const redeeming = next.startsWith('/resgatar');
  const { t } = useI18n();
  const v = t.auth.validation;
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' });

  const handleBlur = (field: 'email' | 'password', value: string) => {
    const err = field === 'email' ? validateEmail(value, v) : validatePassword(value, v);
    setFieldErrors(prev => ({ ...prev, [field]: err }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const emailErr = validateEmail(formData.get('email') as string, v);
    const passErr = validatePassword(formData.get('password') as string, v);
    if (emailErr || passErr) {
      setFieldErrors({ email: emailErr, password: passErr });
      return;
    }

    setIsLoading(true);
    setError('');

    const result = await loginAction(formData);
    if (result?.error) {
      setError(result.error);
      setIsLoading(false);
    }
  };

  return (
    <>
      <FormError message={error} />
      {passwordReset && <FormNote>{t.auth.login.passwordReset}</FormNote>}
      {accountDeleted && <FormNote>{t.auth.login.accountDeleted}</FormNote>}
      {isGuest && !redeeming && <FormNote>{t.auth.login.guestCarry}</FormNote>}

      <ArrivalEntry {...arrival} next={next} />

      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        {next && <input type="hidden" name="next" value={next} />}
        <AuthField
          label={t.auth.fields.email}
          name="email"
          type="email"
          autoComplete="email"
          required
          error={fieldErrors.email}
          onBlur={e => handleBlur('email', e.target.value)}
          onChange={e => fieldErrors.email && handleBlur('email', e.target.value)}
          placeholder={t.auth.fields.emailPlaceholder}
        />
        <div>
          <AuthField
            label={t.auth.fields.password}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            error={fieldErrors.password}
            onBlur={e => handleBlur('password', e.target.value)}
            onChange={e => fieldErrors.password && handleBlur('password', e.target.value)}
            placeholder="••••••••"
          />
          <p className="mt-1.5 text-right text-caption">
            <Link href="/esqueci-senha" className="link-pen">
              {t.auth.login.forgot}
            </Link>
          </p>
        </div>

        <button type="submit" disabled={isLoading} className={arrival.startNow ? quietSubmitClasses : submitClasses}>
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t.errors.loading.label} /> : t.auth.login.submit}
        </button>
      </form>

      {/* A guest entering as another guest would leave the first one's progress behind. */}
      {!redeeming && !isGuest && !arrival.startNow && <GuestButton next={next || undefined} />}

      <p className="text-center mt-4 text-ink-600 text-caption">
        {t.auth.login.noAccount}{' '}
        <Link href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="link-pen">
          {t.auth.login.createOne}
        </Link>
      </p>
    </>
  );
}
