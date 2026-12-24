import { getI18n } from '@/i18n/server';
import { getSession } from '@/lib/session';
import { guestTokenOf } from '@/lib/account';
import { safeNextPath } from '@/lib/safe-next-path';
import { loadArrival } from '@/lib/load-arrival';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ArrivalBookCard, ArrivalBookPanel } from '@/components/auth/ArrivalBookCard';
import { RegisterForm } from './RegisterForm';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, '');
  const [{ t, locale }, session, arrival] = await Promise.all([getI18n(), getSession(), loadArrival(next)]);
  const isGuest = Boolean(guestTokenOf(session));
  const book = arrival?.book;
  return (
    <AuthScreen
      title={t.auth.register.title}
      other={{ question: t.auth.register.hasAccount, label: t.auth.register.login, href: next ? `/login?next=${encodeURIComponent(next)}` : '/login' }}
      book={book && <ArrivalBookPanel kind={arrival.kind} book={book} locale={locale} t={t} />}
    >
      {book && <ArrivalBookCard kind={arrival.kind} book={book} locale={locale} t={t} />}
      <RegisterForm
        next={next}
        isGuest={isGuest}
        arrival={{ startNow: Boolean(book) && arrival?.kind !== 'code' && !isGuest, codeStatus: arrival?.code ?? null }}
      />
    </AuthScreen>
  );
}
