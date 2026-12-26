import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { isGuestEmail } from '@chess-openings/domain'
import { RepertoireScreen } from '@/components/repertoire/RepertoireScreen'
import { getI18n } from '@/i18n/server'
import { apiClient } from '@/lib/api-client'
import { loginPathFor } from '@/lib/safe-next-path'
import { getSession } from '@/lib/session'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.repertoire.meta.title }
}

export default async function RepertoirePage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/repertorio'))
  const { locale } = await getI18n()
  const page = await apiClient.repertoire.page({ language: locale }, session.apiToken)
  // Nobody counted the games yet: there is nothing to answer. The moves already chosen keep their
  // practice (/repertorio/treinar), which needs no count.
  if (!page.readAt) notFound()
  const guest = isGuestEmail(session.email)
  return (
    // A guest has a line more on top.
    <main className={`flex flex-1 flex-col p-2 lg:px-5 lg:py-4 [--below:calc(var(--tabbar-height)+env(safe-area-inset-bottom))] ${guest ? '[--above:40px] [--around:660px]' : '[--around:624px]'}`}>
      <RepertoireScreen initial={page} signedIn />
    </main>
  )
}
