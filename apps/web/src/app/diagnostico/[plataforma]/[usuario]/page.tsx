import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { PLATFORM_LABEL, parseDiagnosisParams } from '@/lib/diagnosis'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import { OG_LOCALE } from '@/i18n/locales'
import DiagnosisForm from '../../DiagnosisForm'
import { DiagnosisHeader } from '../../DiagnosisHeader'
import DiagnosisResult, { DiagnosisPending } from '../../DiagnosisResult'

// Recomputed on each visit (the API keeps the platform's games in a short cache).
export const dynamic = 'force-dynamic'

type Params = Promise<{ plataforma: string; usuario: string }>

async function readParams(params: Params) {
  const { plataforma, usuario } = await params
  return parseDiagnosisParams({ plataforma, usuario: decodeURIComponent(usuario) })
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const [query, { t, locale }] = await Promise.all([readParams(params), getI18n()])
  if (!query) return { title: t.diagnosis.meta.title }
  const title = format(t.diagnosis.visual.metaTitle, { username: query.username })
  const description = format(t.diagnosis.visual.metaDescription, {
    username: query.username,
    platform: PLATFORM_LABEL[query.platform],
  })
  // The card in the language of the link: /en/diagnostico/... previews in English.
  const image = `${localizedPath(`${diagnosisPath(query.platform, query.username)}/cartao`, locale)}?formato=link`
  return {
    title,
    description,
    openGraph: { title, description, locale: OG_LOCALE[locale], images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default async function DiagnosisPermanentPage({ params }: { params: Params }) {
  const [session, query, { t }] = await Promise.all([getSession(), readParams(params), getI18n()])
  if (!query) notFound()
  const text = t.diagnosis

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} text={text.page} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-20">
        <h1 className="text-[22px] sm:text-[26px] text-ink-700">{text.meta.title}</h1>
        <Suspense key={`${query.platform}:${query.username}`} fallback={<DiagnosisPending platform={query.platform} />}>
          <DiagnosisResult platform={query.platform} username={query.username} signedIn={session !== null} />
        </Suspense>

        <section className="mt-20 max-w-2xl" aria-labelledby="faca-o-seu">
          <h2 id="faca-o-seu" className="font-display font-semibold text-[28px] sm:text-[34px] leading-tight">
            {text.visual.makeYoursTitle}
          </h2>
          <p className="mt-3 text-[16px] text-ink-500 leading-relaxed">{text.visual.makeYoursText}</p>
          <DiagnosisForm platform={query.platform} username="" />
        </section>
      </main>
    </div>
  )
}
