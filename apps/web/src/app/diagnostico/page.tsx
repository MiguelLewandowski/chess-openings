import type { Metadata } from 'next'
import { Suspense } from 'react'
import Link from 'next/link'
import { getSession } from '@/lib/session'
import { parseDiagnosisParams } from '@/lib/diagnosis'
import { BrandLogo, BrandSymbol, buttonClasses } from '@/components/ui'
import DiagnosisForm from './DiagnosisForm'
import DiagnosisResult, { DiagnosisPending } from './DiagnosisResult'

export const metadata: Metadata = {
  title: 'Diagnóstico de aberturas',
  description:
    'Digite seu usuário do Lichess ou do Chess.com e veja em quais aberturas você faz menos pontos do que o rating dos adversários previa.',
}

// Public on purpose: a visitor runs the diagnosis without an account.
export const dynamic = 'force-dynamic'

type SearchParams = Promise<{ plataforma?: string | string[]; usuario?: string | string[] }>

export default async function DiagnosisPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, params] = await Promise.all([getSession(), searchParams])
  const query = parseDiagnosisParams(params)
  const typed = typeof params.usuario === 'string' ? params.usuario : ''

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label="Início">
            <BrandLogo className="h-8 sm:h-9 max-[359px]:hidden" />
            <BrandSymbol className="h-9 w-9 min-[360px]:hidden" />
          </Link>
          <nav className="flex items-center gap-2">
            {session ? (
              <Link href="/openings" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                Ir para as aberturas
              </Link>
            ) : (
              <>
                <Link href="/login" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                  Entrar
                </Link>
                <Link href="/register" className={buttonClasses({ size: 'sm' })}>
                  Criar conta
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16 pb-20">
        <section className="max-w-2xl">
          <p className="text-[12px] font-bold tracking-[0.14em] uppercase text-ink-400 mb-4">Diagnóstico grátis</p>
          <h1 className="font-display font-semibold text-[34px] sm:text-[48px] leading-[1.06]">
            Em quais aberturas você perde pontos?
          </h1>
          <p className="mt-5 text-[16px] sm:text-[17px] text-ink-500 leading-relaxed">
            Lemos as suas últimas 200 partidas públicas de blitz, rápidas e clássicas e comparamos o resultado de cada
            abertura com o que o rating dos seus adversários previa. Não precisa de conta e nada fica guardado.
          </p>
          <DiagnosisForm platform={query?.platform ?? 'lichess'} username={query?.username ?? typed} />
          {!query && typed && (
            <p className="mt-3 text-[14px] text-danger-strong" role="alert">
              Confira o nome de usuário: só letras, números, &quot;_&quot; e &quot;-&quot;.
            </p>
          )}
        </section>

        {query && (
          // The key restarts the boundary for each new player, so the wait shows every time.
          <Suspense key={`${query.platform}:${query.username}`} fallback={<DiagnosisPending platform={query.platform} />}>
            <DiagnosisResult platform={query.platform} username={query.username} />
          </Suspense>
        )}
      </main>
    </div>
  )
}
