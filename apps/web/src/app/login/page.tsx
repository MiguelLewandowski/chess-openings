import type { Metadata } from 'next';
import { getI18n } from '@/i18n/server';
import { localizedPath } from '@/i18n/negotiate';
import { getSession } from '@/lib/session';
import { guestTokenOf } from '@/lib/account';
import { safeNextPath } from '@/lib/safe-next-path';
import { loadArrival } from '@/lib/load-arrival';
import { bookPreview } from '@/lib/arrival-text';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ArrivalBookCard, ArrivalBookPanel } from '@/components/auth/ArrivalBookCard';
import { LoginForm } from './LoginForm';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; senha?: string; conta?: string }>;
}

// A lesson link lands here without a session, so this page answers with the course's preview. Out
// of the search engines: the course's own page is the one to find.
export async function generateMetadata({ searchParams }: LoginPageProps): Promise<Metadata> {
  const next = safeNextPath((await searchParams).next, '');
  const { t, locale } = await getI18n();
  const arrival = await loadArrival(next);
  if (!arrival?.book || arrival.kind === 'code') return { title: t.auth.login.title };
  const canonical = localizedPath(`/login?next=${encodeURIComponent(next)}`, locale);
  return { ...bookPreview({ book: arrival.book, canonical, locale, t }), robots: { index: false } };
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(params.next, '');
  const [{ t, locale }, session, arrival] = await Promise.all([getI18n(), getSession(), loadArrival(next)]);
  const isGuest = Boolean(guestTokenOf(session));
  const book = arrival?.book;
  return (
    <AuthScreen
      title={t.auth.login.title}
      other={{ question: t.auth.login.noAccount, label: t.auth.login.createOne, href: next ? `/register?next=${encodeURIComponent(next)}` : '/register' }}
      book={book && <ArrivalBookPanel kind={arrival.kind} book={book} locale={locale} t={t} />}
    >
      {book && <ArrivalBookCard kind={arrival.kind} book={book} locale={locale} t={t} />}
      <LoginForm
        next={next}
        isGuest={isGuest}
        passwordReset={params.senha === 'redefinida'}
        accountDeleted={params.conta === 'apagada'}
        arrival={{ startNow: Boolean(book) && arrival?.kind !== 'code' && !isGuest, codeStatus: arrival?.code ?? null }}
      />
    </AuthScreen>
  );
}
