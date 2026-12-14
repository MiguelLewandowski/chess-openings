import { getI18n } from '@/i18n/server';
import { getSession } from '@/lib/session';
import { guestTokenOf } from '@/lib/account';
import { safeNextPath } from '@/lib/safe-next-path';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { RegisterForm } from './RegisterForm';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { t } = await getI18n();
  const isGuest = Boolean(guestTokenOf(await getSession()));
  return (
    <AuthScreen title={t.auth.register.title} lead={t.auth.register.lead}>
      <RegisterForm next={safeNextPath(next, '')} isGuest={isGuest} />
    </AuthScreen>
  );
}
