import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PublicHeader, publicHeaderLink } from '@/components/layout/PublicHeader'
import { RepertoireScreen } from '@/components/repertoire/RepertoireScreen'
import { localizedPath } from '@/i18n/negotiate'
import { getI18n } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n()
  return { title: t.repertoire.meta.title, description: t.repertoire.meta.description, alternates: { canonical: localizedPath('/repertorio', locale) } }
}

// The repertoire for who has no session, served at /repertorio (see lib/public-page-path). The first
// answer kept creates a guest and Next draws this page again with their session: it must not send
// them away, or the "it is in your repertoire" would never be seen.
export default async function PublicRepertoirePage() {
  const [session, { t, locale }] = await Promise.all([getSession(), getI18n()])
  const page = await apiClient.repertoire.page({ language: locale }, session?.apiToken)
  // Nobody counted the games yet (see the student's own page).
  if (!page.readAt) notFound()
  return (
    <div className="flex min-h-dvh flex-col bg-surface-app font-body text-ink-900">
      <PublicHeader homeLabel={t.home.header.home}>
        {!session && (
          <Link href="/login?next=%2Frepertorio" className={`${publicHeaderLink} whitespace-nowrap font-semibold`}>
            {t.home.header.login}
          </Link>
        )}
      </PublicHeader>
      <main className="flex flex-1 flex-col p-2 [--above:64px] [--around:562px] lg:px-5 lg:py-3.5">
        <RepertoireScreen initial={page} signedIn={Boolean(session)} />
      </main>
    </div>
  )
}
