import type { Metadata } from 'next'
import { getI18n } from '@/i18n/server'
import { resetTokenFrom } from '@/lib/account'
import { AuthScreen } from '@/components/auth/AuthScreen'
import { UnsubscribeCard } from './UnsubscribeCard'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.reminders.unsubscribe.title, robots: { index: false } }
}

// Opened from the link at the bottom of the reminder e-mail. The reminders go off as the page
// opens (one click, no login); the page then offers to turn them back on.
export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  const { t } = await getI18n()
  return (
    <AuthScreen title={t.reminders.unsubscribe.title} lead={t.reminders.unsubscribe.lead}>
      <UnsubscribeCard token={resetTokenFrom(token)} />
    </AuthScreen>
  )
}
