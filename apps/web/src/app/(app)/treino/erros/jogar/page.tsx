import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DrillPage } from '@/components/drill/DrillPage'
import { MistakeTrainer } from '@/components/mistakes/MistakeTrainer'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.mistakes.meta.play }
}

// The board of the mistake cards due today. The first comes with the page; the next ones from the
// board itself, one at a time.
export default async function MistakePlayPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/treino/erros/jogar'))
  const [{ t }, next] = await Promise.all([getI18n(), apiClient.mistakes.next(session.apiToken)])

  return (
    <DrillPage back={{ href: '/treino/erros', label: t.mistakes.heading }} heading={t.mistakes.meta.play} sound>
      <MistakeTrainer initial={next.card} dueLeft={next.dueLeft} />
    </DrillPage>
  )
}
