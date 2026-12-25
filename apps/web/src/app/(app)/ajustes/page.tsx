import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isGuestEmail } from '@chess-openings/domain'
import { LegalLinks } from '@/components/legal/LegalLinks'
import { NotebookSheet, RULED_SHEET, SheetTitle } from '@/components/notebook'
import { apiClient } from '@/lib/api-client'
import { cn } from '@/lib/cn'
import { loginPathFor } from '@/lib/safe-next-path'
import { getSession } from '@/lib/session'
import { THEME_COOKIE, parseTheme } from '@/lib/theme-preference'
import { getI18n } from '@/i18n/server'
import { DeleteAccount } from './DeleteAccount'
import { SettingsChoices } from './SettingsChoices'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.settings.meta.title }
}

// A page of the notebook with the choices ticked by hand, and the account's data under them.
export default async function SettingsPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/ajustes'))
  const { t } = await getI18n()
  const isGuest = isGuestEmail(session.email)

  const [summary, reminders, cookieStore] = await Promise.all([
    apiClient.progress.today(session.apiToken).catch(() => null),
    // A guest has no real e-mail, so there is nothing to switch.
    isGuest ? null : apiClient.reminders.preference(session.apiToken),
    cookies(),
  ])

  return (
    <main className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <NotebookSheet className={cn('mx-auto max-w-[1180px]', RULED_SHEET)}>
        <p className="w-fit text-body leading-9">
          <Link href="/profile" className="link-pen">{t.profile.meta.title}</Link>
        </p>
        <SheetTitle>{t.settings.title}</SheetTitle>
        <div className="mt-9">
          <SettingsChoices
            theme={parseTheme(cookieStore.get(THEME_COOKIE)?.value)}
            pomodorosToday={summary?.pomodorosToday ?? 0}
            reminders={reminders?.enabled ?? null}
          />
        </div>
        <section aria-labelledby="sua-conta" className="mt-9 grid gap-x-8 sm:grid-cols-[132px_minmax(0,1fr)]">
          <h2 id="sua-conta" className="font-display text-[20px] font-semibold leading-9 text-ink-900">{t.settings.data.title}</h2>
          <div className="flex min-w-0 flex-col items-start text-body leading-9">
            {!isGuest && <p className="max-w-full break-words text-ink-700">{session.email}</p>}
            <div className="flex w-full flex-wrap gap-x-7">
              {/* A plain link, not next/link: it downloads a file, and must not be fetched ahead of the click. */}
              <a href="/meus-dados" className="link-pen">{t.settings.data.download}</a>
              {session.role === 'STUDENT' && <DeleteAccount hasPassword={!isGuest} />}
            </div>
          </div>
        </section>
        <LegalLinks t={t} className="mt-9" />
      </NotebookSheet>
    </main>
  )
}
