'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { forgotPasswordAction } from '@/app/actions/auth.actions';
import { AuthField } from '@/components/auth/AuthField';
import { FormError, FormNote, submitClasses } from '@/components/auth/AuthScreen';
import { useI18n } from '@/i18n/client';

export function ForgotPasswordForm() {
  const { t } = useI18n();
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(formData.get('email') ?? '').trim())) {
      setFieldError(t.auth.validation.email);
      return;
    }

    setFieldError('');
    setError('');
    setIsLoading(true);
    const result = await forgotPasswordAction(formData);
    setIsLoading(false);
    if ('error' in result) setError(result.error);
    else setSent(true);
  };

  return (
    <>
      <FormError message={error} />
      {/* A live region present from the start, so the confirmation is read out when it appears. */}
      <div role="status">{sent && <FormNote>{t.auth.forgot.sent}</FormNote>}</div>
      {!sent && (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AuthField
            label={t.auth.fields.email}
            name="email"
            type="email"
            autoComplete="email"
            required
            error={fieldError}
            placeholder={t.auth.fields.emailPlaceholder}
          />
          <button type="submit" disabled={isLoading} className={submitClasses}>
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t.errors.loading.label} /> : t.auth.forgot.submit}
          </button>
        </form>
      )}

      <p className="text-center mt-6 text-[13px]">
        <Link href="/login" className="text-accent font-semibold hover:underline underline-offset-4">
          {t.auth.forgot.back}
        </Link>
      </p>
    </>
  );
}
