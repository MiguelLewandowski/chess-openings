'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { MIN_PASSWORD_LENGTH } from '@chess-openings/domain';
import { resetPasswordAction } from '@/app/actions/auth.actions';
import { AuthField } from '@/components/auth/AuthField';
import { focusFirstError, FormError, submitClasses } from '@/components/auth/FormParts';
import { useI18n } from '@/i18n/client';
import { answerOr } from '@/lib/server-action';

export function ResetPasswordForm({ token }: { token: string }) {
  const { t } = useI18n();
  const v = t.auth.validation;
  const [error, setError] = useState('');
  const [invalidLink, setInvalidLink] = useState(!token);
  const [fieldErrors, setFieldErrors] = useState({ password: '', confirm: '' });
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const password = String(formData.get('password') ?? '');
    const confirm = String(formData.get('confirm') ?? '');
    const errors = {
      password: password.length >= MIN_PASSWORD_LENGTH ? '' : v.passwordShort,
      confirm: password === confirm ? '' : v.passwordMismatch,
    };
    setFieldErrors(errors);
    if (errors.password || errors.confirm) {
      focusFirstError(e.currentTarget, errors);
      return;
    }

    setError('');
    setIsLoading(true);
    const result = await answerOr(resetPasswordAction(formData), { error: t.errors.noAnswer, invalidLink: false });
    if (result?.error) {
      setError(result.error);
      if (result.invalidLink) setInvalidLink(true);
      setIsLoading(false);
    }
  };

  if (invalidLink) {
    return (
      <>
        <FormError message={error || t.auth.reset.invalidLink} />
        <Link href="/esqueci-senha" className={submitClasses}>
          {t.auth.reset.requestNew}
        </Link>
      </>
    );
  }

  return (
    <>
      <FormError message={error} />
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <input type="hidden" name="token" value={token} />
        <AuthField
          label={t.auth.fields.newPassword}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          error={fieldErrors.password}
        />
        <AuthField
          label={t.auth.fields.confirmPassword}
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          error={fieldErrors.confirm}
        />
        <button type="submit" disabled={isLoading} className={submitClasses}>
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t.errors.loading.label} /> : t.auth.reset.submit}
        </button>
      </form>
    </>
  );
}
