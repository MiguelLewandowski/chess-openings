import type { Metadata } from 'next';
import { getI18n } from '@/i18n/server';
import { resetTokenFrom } from '@/lib/account';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ResetPasswordForm } from './ResetPasswordForm';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.reset.title };
}

// Opened from the link in the reset e-mail. Whether the token is still valid is only known
// when the form is sent: checking it here would spend a request on every page view.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  const { t } = await getI18n();
  return (
    <AuthScreen title={t.auth.reset.title} lead={t.auth.reset.lead}>
      <ResetPasswordForm token={resetTokenFrom(token)} />
    </AuthScreen>
  );
}
