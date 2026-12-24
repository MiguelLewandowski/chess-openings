import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ChevronLeft } from 'lucide-react'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { PageBody } from '@/components/layout/Page'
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
    <div className="flex-1">
      <PageBody compact className="w-full">
        <div className="mb-1 sm:mb-4 lg:mb-2 flex items-center justify-between gap-3">
          <Link href="/treino/erros" className="inline-flex min-h-9 items-center gap-1 rounded-[6px] pr-2 text-[17px] font-semibold text-ink-600 hover:text-ink-900 transition-colors">
            <ChevronLeft className="w-4 h-4" aria-hidden />
            {t.mistakes.heading}
          </Link>
          <SoundToggle className="-my-0.5" />
        </div>
        <h1 className="sr-only">{t.mistakes.meta.play}</h1>
        <MistakeTrainer initial={next.card} dueLeft={next.dueLeft} />
      </PageBody>
    </div>
  )
}
