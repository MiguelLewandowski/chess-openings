import type { Metadata } from 'next'
import { Suspense } from 'react'
import { notFound } from 'next/navigation'
import { getSession } from '@/lib/session'
import { PLATFORM_LABEL, parseDiagnosisParams } from '@/lib/diagnosis'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import DiagnosisForm from '../../DiagnosisForm'
import { DiagnosisHeader } from '../../DiagnosisHeader'
import DiagnosisResult, { DiagnosisPending } from '../../DiagnosisResult'
import { VISUAL_COPY } from '@/lib/diagnosis-visual-copy'

// Recomputed on each visit (the API keeps the platform's games in a short cache).
export const dynamic = 'force-dynamic'

type Params = Promise<{ plataforma: string; usuario: string }>

async function readParams(params: Params) {
  const { plataforma, usuario } = await params
  return parseDiagnosisParams({ plataforma, usuario: decodeURIComponent(usuario) })
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const query = await readParams(params)
  if (!query) return { title: VISUAL_COPY.pageTitle }
  const title = VISUAL_COPY.metaTitle(query.username)
  const description = VISUAL_COPY.metaDescription(query.username, PLATFORM_LABEL[query.platform])
  const image = `${diagnosisPath(query.platform, query.username)}/cartao?formato=link`
  return {
    title,
    description,
    openGraph: { title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}

export default async function DiagnosisPermanentPage({ params }: { params: Params }) {
  const [session, query] = await Promise.all([getSession(), readParams(params)])
  if (!query) notFound()

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-20">
        <h1 className="text-[22px] sm:text-[26px] text-ink-700">{VISUAL_COPY.pageTitle}</h1>
        <Suspense key={`${query.platform}:${query.username}`} fallback={<DiagnosisPending platform={query.platform} />}>
          <DiagnosisResult platform={query.platform} username={query.username} signedIn={session !== null} />
        </Suspense>

        <section className="mt-20 max-w-2xl" aria-labelledby="faca-o-seu">
          <h2 id="faca-o-seu" className="font-display font-semibold text-[28px] sm:text-[34px] leading-tight">
            {VISUAL_COPY.makeYoursTitle}
          </h2>
          <p className="mt-3 text-[16px] text-ink-500 leading-relaxed">
            {VISUAL_COPY.makeYoursText}
          </p>
          <DiagnosisForm platform={query.platform} username="" />
        </section>
      </main>
    </div>
  )
}
