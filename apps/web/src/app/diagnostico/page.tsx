import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { parseDiagnosisParams } from '@/lib/diagnosis'
import { diagnosisPath } from '@/lib/diagnosis-visual'
import DiagnosisForm from './DiagnosisForm'
import { DiagnosisHeader } from './DiagnosisHeader'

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
  // The form is a plain GET; the result lives at its permanent, shareable address.
  if (query) redirect(diagnosisPath(query.platform, query.username))

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <DiagnosisHeader signedIn={session !== null} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-16 pb-20">
        <section className="max-w-2xl">
          <h1 className="font-display font-semibold text-[34px] sm:text-[48px] leading-[1.06]">
            Em quais aberturas você perde pontos?
          </h1>
          <p className="mt-5 text-[16px] sm:text-[17px] text-ink-500 leading-relaxed">
            Lemos as suas últimas 200 partidas públicas de blitz, rápidas e clássicas e comparamos o resultado de cada
            abertura com o que o rating dos seus adversários previa. É grátis, não precisa de conta e nada fica guardado.
          </p>
          <DiagnosisForm platform="lichess" username={typed} />
          {typed && (
            <p className="mt-3 text-[14px] text-danger-strong" role="alert">
              Confira o nome de usuário: só letras, números, &quot;_&quot; e &quot;-&quot;.
            </p>
          )}
        </section>

      </main>
    </div>
  )
}
