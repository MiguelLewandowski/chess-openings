import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { parseDiagnosisParams } from '@/lib/diagnosis'
import DiagnosisForm from './DiagnosisForm'
import { DiagnosisExample } from '@/components/landing/DiagnosisExample'
import { DiagnosisHeader } from './DiagnosisHeader'
import { LegalLinks } from '@/components/legal/LegalLinks'
import { getI18n } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import { previewMetadata } from '@/lib/site-metadata'

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getI18n()
  return previewMetadata({ title: t.diagnosis.page.title, description: t.diagnosis.meta.description, image: '/diagnostico/imagem', locale })
}

// Public on purpose: a visitor runs the diagnosis without an account.
export const dynamic = 'force-dynamic'

type SearchParams = Promise<{ plataforma?: string | string[]; usuario?: string | string[] }>

export default async function DiagnosisPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, params, { t, locale }] = await Promise.all([getSession(), searchParams, getI18n()])
  const text = t.diagnosis.page
  const query = parseDiagnosisParams(params)
  const typed = typeof params.usuario === 'string' ? params.usuario : ''
  // The form is a plain GET; the result lives at its permanent, shareable address. No loading.tsx
  // here on purpose: with one, the redirect comes after the page started streaming and the visitor
  // sees the browser's error screen (React #310) before the result.
  if (query) redirect(localizedPath(diagnosisPath(query.platform, query.username), locale))

  return (
    <div className="diag-a min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-16 grid grid-cols-1 lg:grid-cols-[5fr_6fr] gap-x-14 gap-y-12 items-center">
        <section>
          <h1 className="font-display font-medium text-title sm:text-display leading-[1.04] tracking-[-0.01em] text-balance">{text.title}</h1>
          <p className="mt-4 text-body text-ink-700 leading-relaxed max-w-[34rem]">{text.lead}</p>
          <DiagnosisForm platform="lichess" username={typed} />
          {typed && (
            <p className="mt-3 text-caption text-danger-strong" role="alert">
              {text.invalidUsername}
            </p>
          )}
        </section>
        <DiagnosisExample example={t.home.diagnosis.example} note={t.home.diagnosis.exampleNote} />
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 sm:px-6 lg:px-8">
        <LegalLinks t={t} />
      </footer>
    </div>
  )
}
