'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { registerAction } from '@/app/actions/auth.actions';
import GuestButton from '@/components/GuestButton';
import { ArrivalEntry, type ArrivalEntryProps } from '@/components/auth/ArrivalEntry';
import { LegalNote } from '@/components/legal/LegalNote';
import { AuthField } from '@/components/auth/AuthField';
import { FormError, FormNote, quietSubmitClasses, submitClasses } from '@/components/auth/FormParts';
import { useI18n } from '@/i18n/client';
import type { Messages } from '@/i18n/messages';

type Validation = Messages['auth']['validation'];
type Field = 'name' | 'email' | 'password';

function validate(field: Field, value: string, v: Validation) {
  if (field === 'name') return value.trim().length > 0 ? '' : v.nameRequired;
  if (field === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? '' : v.email;
  // Same floor as the API (RegisterDto): a shorter one would pass here and fail there.
  return value.length >= 8 ? '' : v.passwordShort;
}

// `next` (e.g. /resgatar/CODE) is where to go once signed in.
export function RegisterForm({
  next,
  isGuest,
  arrival,
}: {
  next: string;
  isGuest: boolean;
  arrival: Omit<ArrivalEntryProps, 'next'>;
}) {
  // Coming to redeem a paid course: a guest account would lose it, so no guest button here.
  const redeeming = next.startsWith('/resgatar');
  const { t } = useI18n();
  const v = t.auth.validation;
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ name: '', email: '', password: '' });

  const handleBlur = (field: Field, value: string) => {
    setFieldErrors(prev => ({ ...prev, [field]: validate(field, value, v) }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const errors = {
      name: validate('name', formData.get('name') as string, v),
      email: validate('email', formData.get('email') as string, v),
      password: validate('password', formData.get('password') as string, v),
    };
    if (errors.name || errors.email || errors.password) {
      setFieldErrors(errors);
      return;
    }

    setIsLoading(true);
    setError('');

    const result = await registerAction(formData);
    if (result?.error) {
      setError(result.error);
      setIsLoading(false);
    }
  };

  return (
    <>
      <FormError message={error} />
      {isGuest && <FormNote>{t.auth.register.guestCarry}</FormNote>}

      <ArrivalEntry {...arrival} next={next} />

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {next && <input type="hidden" name="next" value={next} />}
        <AuthField
          label={t.auth.fields.name}
          name="name"
          type="text"
          autoComplete="name"
          required
          error={fieldErrors.name}
          onBlur={e => handleBlur('name', e.target.value)}
          onChange={e => fieldErrors.name && handleBlur('name', e.target.value)}
          placeholder={t.auth.fields.namePlaceholder}
        />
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
        <AuthField
          label={t.auth.fields.password}
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          error={fieldErrors.password}
          onBlur={e => handleBlur('password', e.target.value)}
          onChange={e => fieldErrors.password && handleBlur('password', e.target.value)}
          placeholder="••••••••"
        />

        {!arrival.startNow && <LegalNote />}

        <button type="submit" disabled={isLoading} className={arrival.startNow ? quietSubmitClasses : submitClasses}>
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" aria-label={t.errors.loading.label} /> : t.auth.register.submit}
        </button>
      </form>

      {/* A guest entering as another guest would leave the first one's progress behind. */}
      {!redeeming && !isGuest && !arrival.startNow && <GuestButton next={next || undefined} legal={false} />}

      <p className="text-center mt-6 text-ink-600 text-caption">
        {t.auth.register.hasAccount}{' '}
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="link-pen">
          {t.auth.register.login}
        </Link>
      </p>
    </>
  );
}
