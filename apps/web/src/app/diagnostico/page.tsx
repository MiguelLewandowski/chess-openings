import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { getSession } from '@/lib/session'
import { parseDiagnosisParams } from '@/lib/diagnosis'
import { BrandLogo, BrandSymbol, buttonClasses } from '@/components/ui'
import DiagnosisForm from './DiagnosisForm'
import DiagnosisResult, { DiagnosisPending } from './DiagnosisResult'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.diagnosis.meta.title, description: t.diagnosis.meta.description }
}

// Public on purpose: a visitor runs the diagnosis without an account.
export const dynamic = 'force-dynamic'

type SearchParams = Promise<{ plataforma?: string | string[]; usuario?: string | string[] }>

export default async function DiagnosisPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, params, { t }] = await Promise.all([getSession(), searchParams, getI18n()])
  const text = t.diagnosis.page
  const query = parseDiagnosisParams(params)
  const typed = typeof params.usuario === 'string' ? params.usuario : ''

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={text.home}>
            <BrandLogo className="h-8 sm:h-9 max-[479px]:hidden" />
            <BrandSymbol className="h-9 w-9 min-[480px]:hidden" />
          </Link>
          <nav className="flex items-center gap-1.5 sm:gap-2">
            {/* Under 360px the language shows as its icon, so both buttons still fit. */}
            <LanguageSwitcher className="max-[359px]:[&>span]:hidden" />
            {session ? (
              <Link href="/openings" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'whitespace-nowrap' })}>
                {text.goToOpenings}
              </Link>
            ) : (
              <>
                <Link href="/login" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'whitespace-nowrap' })}>
                  {text.login}
                </Link>
                <Link href="/register" className={buttonClasses({ size: 'sm', className: 'whitespace-nowrap' })}>
                  {text.register}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16 pb-20">
        <section className="max-w-2xl">
          <h1 className="font-display font-semibold text-[34px] sm:text-[48px] leading-[1.06]">
            {text.title}
          </h1>
          <p className="mt-5 text-[16px] sm:text-[17px] text-ink-500 leading-relaxed">{text.lead}</p>
          <DiagnosisForm platform={query?.platform ?? 'lichess'} username={query?.username ?? typed} />
          {!query && typed && (
            <p className="mt-3 text-[14px] text-danger-strong" role="alert">
              {text.invalidUsername}
            </p>
          )}
        </section>

        {query && (
          // The key restarts the boundary for each new player, so the wait shows every time.
          <Suspense key={`${query.platform}:${query.username}`} fallback={<DiagnosisPending platform={query.platform} />}>
            <DiagnosisResult platform={query.platform} username={query.username} signedIn={session !== null} />
          </Suspense>
        )}
      </main>
    </div>
  )
}
