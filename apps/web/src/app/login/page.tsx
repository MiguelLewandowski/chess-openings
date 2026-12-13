'use client';

import { use, useState } from 'react';
import { safeNextPath } from '@/lib/safe-next-path';
import { COURSE_ACCESS_COPY } from '@/lib/course-access-copy';
import Link from 'next/link';
import { loginAction } from '@/app/actions/auth.actions';
import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/components/ui';
import GuestButton from '@/components/GuestButton';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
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
// only an inside path survives, and both ways in go back to it.
export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath(use(searchParams).next, '');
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
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    const emailErr = validateEmail(email, v);
    const passErr = validatePassword(password, v);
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
    <div className="relative min-h-screen bg-surface-app flex flex-col items-center justify-center px-4 pt-14 pb-8 sm:p-6">
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
        <LanguageSwitcher />
      </div>
      <Link href="/" className="mb-8 flex items-center gap-2.5 no-underline hover:no-underline">
        <BrandLogo className="h-10" />
      </Link>

      <div className="bg-surface-card border border-border-default rounded-[16px] p-6 sm:p-8 max-w-md w-full shadow-lg">
        <h1 className="font-display font-semibold text-[30px] sm:text-[32px] text-ink-900 mb-1">{t.auth.login.title}</h1>
        <p className="text-ink-600 text-[15px] mb-7">{t.auth.login.lead}</p>

        {error && (
          <div className="bg-danger-soft border border-danger/20 text-danger text-[13px] font-medium p-3.5 rounded-[8px] mb-5">
            {error}
          </div>
        )}

        {redeeming && (
          <p className="bg-accent-soft text-accent text-[14px] font-medium p-3.5 rounded-[8px] mb-5">{COURSE_ACCESS_COPY.redeem.registerHint}</p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {next && <input type="hidden" name="next" value={next} />}
          <div>
            <label className="block text-[13px] font-semibold text-ink-700 mb-1.5">{t.auth.fields.email}</label>
            <input
              name="email"
              type="email"
              required
              onBlur={e => handleBlur('email', e.target.value)}
              onChange={e => fieldErrors.email && handleBlur('email', e.target.value)}
              className={`w-full bg-surface-app border rounded-[8px] px-4 h-10 text-[14px] text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150 ${
                fieldErrors.email ? 'border-danger' : 'border-border-default'
              }`}
              placeholder={t.auth.fields.emailPlaceholder}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-[12px] text-danger font-medium">{fieldErrors.email}</p>
            )}
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-ink-700 mb-1.5">{t.auth.fields.password}</label>
            <input
              name="password"
              type="password"
              required
              onBlur={e => handleBlur('password', e.target.value)}
              onChange={e => fieldErrors.password && handleBlur('password', e.target.value)}
              className={`w-full bg-surface-app border rounded-[8px] px-4 h-10 text-[14px] text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150 ${
                fieldErrors.password ? 'border-danger' : 'border-border-default'
              }`}
              placeholder="••••••••"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-[12px] text-danger font-medium">{fieldErrors.password}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 h-10 flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-on-accent rounded-[8px] text-[14px] font-semibold transition-[background-color,box-shadow,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : t.auth.login.submit}
          </button>
        </form>

        {!redeeming && <GuestButton next={next || undefined} />}

        <p className="text-center mt-6 text-ink-500 text-[13px]">
          {t.auth.login.noAccount}{' '}
          <Link href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'} className="text-accent font-semibold hover:underline underline-offset-4">
            {t.auth.login.createOne}
          </Link>
        </p>
      </div>
    </div>
  );
}
