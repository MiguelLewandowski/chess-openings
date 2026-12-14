import { getI18n } from '@/i18n/server';
import { getSession } from '@/lib/session';
import { guestTokenOf } from '@/lib/account';
import { safeNextPath } from '@/lib/safe-next-path';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { LoginForm } from './LoginForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; senha?: string }> }) {
  const params = await searchParams;
  const { t } = await getI18n();
  const isGuest = Boolean(guestTokenOf(await getSession()));
  return (
    <AuthScreen title={t.auth.login.title} lead={t.auth.login.lead}>
      <LoginForm next={safeNextPath(params.next, '')} isGuest={isGuest} passwordReset={params.senha === 'redefinida'} />
    </AuthScreen>
  );
}
