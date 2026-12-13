'use client';

import { use, useState } from 'react';
import { safeNextPath } from '@/lib/safe-next-path';
import { COURSE_ACCESS_COPY } from '@/lib/course-access-copy';
import Link from 'next/link';
import { registerAction } from '@/app/actions/auth.actions';
import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/components/ui';
import GuestButton from '@/components/GuestButton';

function validateName(name: string) {
  return name.trim().length > 0 ? '' : 'O nome é obrigatório.';
}

function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Informe um e-mail válido.';
}

function validatePassword(password: string) {
  return password.length >= 6 ? '' : 'A senha deve ter ao menos 6 caracteres.';
}

// `next` (e.g. /resgatar/CODE) is where to go once signed in; only an inside path survives.
export default function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath(use(searchParams).next, '');
  // Coming to redeem a paid course: a guest account would lose it, so no guest button here.
  const redeeming = next.startsWith('/resgatar');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ name: '', email: '', password: '' });

  const handleBlur = (field: 'name' | 'email' | 'password', value: string) => {
    let err = '';
    if (field === 'name') err = validateName(value);
    else if (field === 'email') err = validateEmail(value);
    else err = validatePassword(value);
    setFieldErrors(prev => ({ ...prev, [field]: err }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const name = formData.get('name') as string;
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    const nameErr = validateName(name);
    const emailErr = validateEmail(email);
    const passErr = validatePassword(password);
    if (nameErr || emailErr || passErr) {
      setFieldErrors({ name: nameErr, email: emailErr, password: passErr });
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

  const inputClass = (hasError: boolean) =>
    `w-full bg-surface-app border rounded-[8px] px-4 h-10 text-[14px] text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-[background-color,border-color,box-shadow] duration-150 ${
      hasError ? 'border-danger' : 'border-border-default'
    }`

  return (
    <div className="min-h-screen bg-surface-app flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <Link href="/" className="mb-8 flex items-center gap-2.5 no-underline hover:no-underline">
        <BrandLogo className="h-10" />
      </Link>

      <div className="bg-surface-card border border-border-default rounded-[16px] p-6 sm:p-8 max-w-md w-full shadow-lg">
        <h1 className="font-display font-semibold text-[30px] sm:text-[32px] text-ink-900 mb-1">Criar conta</h1>
        <p className="text-ink-600 text-[15px] mb-7">Com uma conta, o progresso e as revisões ficam salvos em qualquer aparelho.</p>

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
            <label className="block text-[13px] font-semibold text-ink-700 mb-1.5">Nome</label>
            <input
              name="name"
              type="text"
              required
              onBlur={e => handleBlur('name', e.target.value)}
              onChange={e => fieldErrors.name && handleBlur('name', e.target.value)}
              className={inputClass(!!fieldErrors.name)}
              placeholder="Garry Kasparov"
            />
            {fieldErrors.name && <p className="mt-1 text-[12px] text-danger font-medium">{fieldErrors.name}</p>}
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-ink-700 mb-1.5">E-mail</label>
            <input
              name="email"
              type="email"
              required
              onBlur={e => handleBlur('email', e.target.value)}
              onChange={e => fieldErrors.email && handleBlur('email', e.target.value)}
              className={inputClass(!!fieldErrors.email)}
              placeholder="voce@exemplo.com"
            />
            {fieldErrors.email && <p className="mt-1 text-[12px] text-danger font-medium">{fieldErrors.email}</p>}
          </div>

          <div>
            <label className="block text-[13px] font-semibold text-ink-700 mb-1.5">Senha</label>
            <input
              name="password"
              type="password"
              required
              minLength={6}
              onBlur={e => handleBlur('password', e.target.value)}
              onChange={e => fieldErrors.password && handleBlur('password', e.target.value)}
              className={inputClass(!!fieldErrors.password)}
              placeholder="••••••••"
            />
            {fieldErrors.password && <p className="mt-1 text-[12px] text-danger font-medium">{fieldErrors.password}</p>}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full mt-2 h-10 flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-on-accent rounded-[8px] text-[14px] font-semibold transition-[background-color,box-shadow,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Criar conta'}
          </button>
        </form>

        {!redeeming && <GuestButton />}

        <p className="text-center mt-6 text-ink-500 text-[13px]">
          Já tem uma conta?{' '}
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'} className="text-accent font-semibold hover:underline underline-offset-4">
            Entrar
          </Link>
        </p>
      </div>
    </div>
  );
}
