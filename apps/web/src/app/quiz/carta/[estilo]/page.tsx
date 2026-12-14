import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import { OG_LOCALE } from '@/i18n/locales'
import { buttonClasses } from '@/components/ui'
import { StyleCard } from '@/components/chess/StyleCard'
import { cleanCardName, parseCardStyle, styleCard, styleCardImagePath } from '@/lib/style-card'
import { DiagnosisHeader } from '../../../diagnostico/DiagnosisHeader'

type Params = Promise<{ estilo: string }>
type Search = Promise<{ nome?: string | string[] }>

async function read(params: Params, searchParams: Search) {
  const [{ estilo }, search] = await Promise.all([params, searchParams])
  const raw = Array.isArray(search.nome) ? search.nome[0] : search.nome
  return { style: parseCardStyle(estilo), name: cleanCardName(raw) }
}

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }): Promise<Metadata> {
  const [{ style, name }, { t, locale }] = await Promise.all([read(params, searchParams), getI18n()])
  if (!style) return { title: t.quiz.meta.title }
  const card = styleCard(style, t.quiz, locale)
  const title = name ? format(t.quiz.shared.title, { name, champion: card.champion }) : format(t.quiz.shared.titleNoName, { name: card.title })
  const image = localizedPath(styleCardImagePath(style, name), locale)
  return {
    title,
    description: t.quiz.shared.lead,
    openGraph: { title, description: t.quiz.shared.lead, locale: OG_LOCALE[locale], images: [{ url: image, width: 1080, height: 1350, alt: title }] },
    twitter: { card: 'summary_large_image', title, description: t.quiz.shared.lead, images: [image] },
  }
}

// The page a shared card links to: the card and the invitation to take the quiz.
export default async function SharedStyleCard({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ style, name }, session, { t, locale }] = await Promise.all([read(params, searchParams), getSession(), getI18n()])
  if (!style) notFound()
  const card = styleCard(style, t.quiz, locale)
  const title = name ? format(t.quiz.shared.title, { name, champion: card.champion }) : format(t.quiz.shared.titleNoName, { name: card.title })

  return (
    <div className="diag-a min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} text={t.diagnosis.page} />
      <main className="max-w-[1040px] mx-auto px-5 sm:px-6 pt-8 sm:pt-12 pb-20 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_400px] gap-10 md:gap-16 items-start">
        <div>
          <h1 className="font-display font-medium text-[40px] sm:text-[56px] leading-[1.04] tracking-[-0.015em] text-balance">{title}</h1>
          <p className="mt-5 font-display text-[19px] sm:text-[21px] leading-[1.5] text-ink-700 max-w-[44ch]">{t.quiz.archetypes[style].text}</p>
          <p className="mt-6 text-[15px] text-ink-600 max-w-[52ch]">{t.quiz.shared.lead}</p>
          <Link href="/quiz" className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
            {t.quiz.shared.makeYours}
          </Link>
          <p className="mt-6 font-display italic text-[16px] text-ink-500 max-w-[52ch]">{t.quiz.result.fun}</p>
        </div>
        <div className="flex justify-center md:justify-end">
          <StyleCard card={card} name={name} labels={{ label: t.quiz.card.label, playsLike: t.quiz.card.playsLike }} />
        </div>
      </main>
    </div>
  )
}
