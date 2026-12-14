import type { Metadata } from 'next';
import { getI18n } from '@/i18n/server';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { ForgotPasswordForm } from './ForgotPasswordForm';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.auth.forgot.title };
}

export default async function ForgotPasswordPage() {
  const { t } = await getI18n();
  return (
    <AuthScreen title={t.auth.forgot.title} lead={t.auth.forgot.lead}>
      <ForgotPasswordForm />
    </AuthScreen>
  );
}
