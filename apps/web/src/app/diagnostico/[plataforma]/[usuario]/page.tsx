import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { PLATFORM_LABEL, parseDiagnosisParams } from '@/lib/diagnosis'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import { getI18n } from '@/i18n/server'
import { format } from '@/i18n/format'
import { previewMetadata } from '@/lib/site-metadata'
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
  const title = format(t.diagnosis.result.metaTitle, { username: query.username })
  const description = format(t.diagnosis.result.metaDescription, {
    username: query.username,
    platform: PLATFORM_LABEL[query.platform],
  })
  // The card in the language of the link: /en/diagnostico/... previews in English.
  const image = `${diagnosisPath(query.platform, query.username)}/cartao?formato=link`
  // About one player: a link they may send, never a search result.
  return { ...previewMetadata({ title, description, image, locale }), robots: { index: false } }
}

// No loading.tsx here: the page waits for nothing outside its own Suspense, and one would answer an
// address that cannot exist with 200 instead of 404.
export default async function DiagnosisPermanentPage({ params }: { params: Params }) {
  const [session, query, { t }] = await Promise.all([getSession(), readParams(params), getI18n()])
  if (!query) notFound()
  const text = t.diagnosis

  return (
    <div className="diag-a min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-20">
        <h1 className="sr-only">{text.meta.title}</h1>
        <Suspense key={`${query.platform}:${query.username}`} fallback={<DiagnosisPending platform={query.platform} />}>
          <DiagnosisResult platform={query.platform} username={query.username} signedIn={session !== null} />
        </Suspense>

        <section className="mt-20 max-w-2xl" aria-labelledby="faca-o-seu">
          <h2 id="faca-o-seu" className="font-display font-semibold text-title sm:text-title leading-tight">
            {text.result.makeYoursTitle}
          </h2>
          <p className="mt-3 text-caption text-ink-500 leading-relaxed">{text.result.makeYoursText}</p>
          <DiagnosisForm platform={query.platform} username="" />
        </section>
      </main>
    </div>
  )
}
