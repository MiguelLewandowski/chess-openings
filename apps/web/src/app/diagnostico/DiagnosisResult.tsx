import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { GamePlatform, OpeningDiagnosis, OpeningStat, OpeningWeakness } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import {
  PLATFORM_LABEL,
  colorLabel,
  courseHref,
  deviationSentence,
  evaluationSentence,
  fenAfterMoves,
  marginSentence,
  numberedLine,
  openingLabel,
  scoreSentence,
} from '@/lib/diagnosis'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { buttonClasses } from '@/components/ui'

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function DiagnosisPending({ platform }: { platform: GamePlatform }) {
  return (
    <section className="mt-12 flex items-center gap-4 rounded-[14px] border border-border-subtle bg-surface-card p-6" aria-live="polite">
      <div className="w-8 h-8 shrink-0 rounded-full border-[3px] border-border-default border-t-accent animate-spin" role="status" aria-label="Carregando" />
      <div>
        <p className="font-medium text-ink-900">Buscando suas partidas no {PLATFORM_LABEL[platform]}…</p>
        <p className="text-[14px] text-ink-500">Com 200 partidas, leva uns 15 segundos.</p>
      </div>
    </section>
  )
}

export default async function DiagnosisResult({ platform, username }: { platform: GamePlatform; username: string }) {
  const outcome = await apiClient.diagnosis.run(platform, username)

  if (!outcome.ok) {
    return (
      <section className="mt-12 rounded-[14px] border border-border-default bg-surface-card p-6" role="alert">
        <p className="font-display font-semibold text-[22px] text-ink-900">
          {outcome.status === 404 ? 'Usuário não encontrado' : 'Não deu para fazer o diagnóstico'}
        </p>
        <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">{outcome.message}</p>
      </section>
    )
  }

  return <Diagnosis diagnosis={outcome.diagnosis} />
}

function Diagnosis({ diagnosis }: { diagnosis: OpeningDiagnosis }) {
  const { gamesAnalyzed, weaknesses, firstGameAt, lastGameAt } = diagnosis
  const where = PLATFORM_LABEL[diagnosis.platform]

  if (gamesAnalyzed === 0) {
    return (
      <section className="mt-12 rounded-[14px] border border-border-default bg-surface-card p-6">
        <p className="font-display font-semibold text-[22px] text-ink-900">Nenhuma partida para analisar</p>
        <p className="mt-2 text-[15px] text-ink-500 leading-relaxed">
          Não achamos partidas valendo rating de blitz, rápidas ou clássicas de {diagnosis.username} no {where}.
        </p>
      </section>
    )
  }

  return (
    <section className="mt-12 sm:mt-16" aria-labelledby="resultado">
      <p className="text-[14px] text-ink-500">
        {gamesAnalyzed} {gamesAnalyzed === 1 ? 'partida analisada' : 'partidas analisadas'} de{' '}
        <span className="font-semibold text-ink-700">{diagnosis.username}</span> no {where}
        {firstGameAt && lastGameAt && (
          <>
            , de {dateFormat.format(new Date(firstGameAt))} a {dateFormat.format(new Date(lastGameAt))}
          </>
        )}
        .
      </p>
      <h2 id="resultado" className="font-display font-semibold text-[28px] sm:text-[36px] leading-[1.1] mt-2">
        {weaknesses.length > 0 ? 'Onde você mais perde pontos' : 'Nenhuma abertura claramente abaixo do esperado'}
      </h2>

      {weaknesses.length === 0 ? (
        <p className="mt-4 max-w-2xl text-[16px] text-ink-500 leading-relaxed">
          Em nenhuma abertura com pelo menos {diagnosis.minGames} partidas o seu resultado ficou abaixo do previsto pelo
          rating por mais do que o acaso explica. A tabela abaixo mostra os números de cada uma.
        </p>
      ) : (
        <ol className="mt-8 space-y-6">
          {weaknesses.map((weakness, index) => (
            <WeaknessCard key={`${weakness.family}-${weakness.color}`} weakness={weakness} rank={index + 1} />
          ))}
        </ol>
      )}

      <details className="mt-10 rounded-[14px] border border-border-default bg-surface-card">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">
          Todas as aberturas analisadas
        </summary>
        <OpeningsTable openings={diagnosis.openings} />
      </details>

      <details className="mt-4 rounded-[14px] border border-border-default bg-surface-card">
        <summary className="cursor-pointer select-none px-5 py-4 font-semibold text-ink-800">Como calculamos</summary>
        <div className="px-5 pb-5 space-y-3 text-[15px] text-ink-600 leading-relaxed max-w-3xl">
          <p>
            Para cada partida, a fórmula do rating Elo diz quantos pontos você deveria fazer contra aquele adversário: 50%
            contra alguém do seu nível, uns 76% contra alguém 200 pontos abaixo, uns 24% contra alguém 200 acima. Somamos
            isso por abertura e por cor e comparamos com o que você fez de verdade (vitória vale 1, empate meio).
          </p>
          <p>
            Só vira ponto fraco a abertura com pelo menos {diagnosis.minGames} partidas e uma diferença maior do que o acaso
            costuma produzir. A margem de erro mostra quanto o número ainda pode mudar com mais partidas.
          </p>
          <p>
            O curso recomendado é o do catálogo cujas linhas começam com os mesmos lances que a maioria dessas partidas.
            Usamos só dados públicos e não guardamos nada além de uns minutos de cache.
          </p>
        </div>
      </details>
    </section>
  )
}

function WeaknessCard({ weakness, rank }: { weakness: OpeningWeakness; rank: number }) {
  const { name } = openingLabel(weakness.family)
  const deviation = weakness.course?.deviation ?? null
  const boardLine = deviation ? deviation.line : weakness.typicalLine
  const flipped = weakness.color === 'black'

  return (
    <li className="rounded-[16px] border border-border-default bg-surface-card shadow-sm overflow-hidden">
      <div className="p-5 sm:p-7 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-6 md:gap-8">
        <div className="min-w-0">
          <p className="font-mono text-[13px] text-ink-400">{String(rank).padStart(2, '0')}</p>
          <h3 className="font-display font-semibold text-[24px] sm:text-[28px] leading-tight mt-1">
            {name}, {colorLabel(weakness.color)}
          </h3>
          <p className="mt-3 text-[16px] sm:text-[17px] text-ink-800 leading-relaxed">{scoreSentence(weakness)}</p>

          <ScoreBars score={weakness.score} expected={weakness.expectedScore} />

          <p className="mt-4 text-[14px] text-ink-500 leading-relaxed">{marginSentence(weakness)}</p>
          {weakness.evaluation && (
            <p className="mt-2 text-[14px] text-ink-500 leading-relaxed">{evaluationSentence(weakness.evaluation)}</p>
          )}
        </div>

        {boardLine.length > 0 && (
          <figure className="w-full max-w-[260px] md:max-w-none mx-auto md:mx-0">
            <MiniBoard
              fen={fenAfterMoves(boardLine)}
              flipped={flipped}
              label={`Posição depois de ${numberedLine(boardLine)}`}
            />
            <figcaption className="mt-2 text-[13px] text-ink-500 leading-snug">
              {deviation ? 'Onde você sai da linha do curso: ' : 'Posição típica das suas partidas: '}
              <span className="font-mono text-ink-700">{numberedLine(boardLine)}</span>
            </figcaption>
          </figure>
        )}
      </div>

      <CourseBox weakness={weakness} />
    </li>
  )
}

function ScoreBars({ score, expected }: { score: number; expected: number }) {
  const rows = [
    { label: 'Você fez', value: score, bar: 'bg-danger' },
    { label: 'Esperado', value: expected, bar: 'bg-ink-700' },
  ]
  return (
    <dl className="mt-5 space-y-2.5 max-w-md">
      {rows.map((row) => (
        <div key={row.label} className="grid grid-cols-[76px_minmax(0,1fr)_44px] items-center gap-3">
          <dt className="text-[13px] text-ink-500">{row.label}</dt>
          <div className="h-2.5 rounded-full bg-surface-sunken overflow-hidden">
            <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${Math.max(2, row.value * 100)}%` }} />
          </div>
          <dd className="font-mono text-[14px] text-ink-900 text-right">{percent(row.value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function CourseBox({ weakness }: { weakness: OpeningWeakness }) {
  const { course } = weakness
  if (!course) {
    return (
      <div className="border-t border-border-subtle bg-surface-raised px-5 sm:px-7 py-4 text-[14px] text-ink-500">
        Ainda não temos curso para esta abertura.
      </div>
    )
  }

  return (
    <div className="border-t border-border-subtle bg-accent-subtle px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[12px] font-bold tracking-[0.12em] uppercase text-accent">Curso recomendado</p>
        <p className="font-display font-semibold text-[20px] text-ink-900 mt-0.5">{course.name}</p>
        <p className="text-[14px] text-ink-600 mt-1 leading-relaxed">
          As linhas do curso começam do mesmo jeito que {course.coveredGames} das suas {weakness.games} partidas nesta abertura.
          {course.deviation && <> {deviationSentence(course.deviation)}</>}
        </p>
      </div>
      <Link href={courseHref(course)} className={buttonClasses({ className: 'shrink-0' })}>
        Ver o curso
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  )
}

function OpeningsTable({ openings }: { openings: OpeningStat[] }) {
  return (
    <div className="overflow-x-auto border-t border-border-subtle">
      <table className="w-full text-left text-[14px]">
        <thead className="bg-surface-sunken text-[12px] uppercase tracking-[0.08em] text-ink-500">
          <tr>
            <th className="px-4 sm:px-5 py-3 font-bold">Abertura</th>
            <th className="px-3 py-3 font-bold text-right">Partidas</th>
            <th className="px-3 py-3 font-bold text-right">Você</th>
            <th className="px-4 sm:px-5 py-3 font-bold text-right">Esperado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {openings.map((o) => (
            <tr key={`${o.family}-${o.color}`}>
              <td className="px-4 sm:px-5 py-3 text-ink-900">
                {openingLabel(o.family).name} <span className="text-ink-400">{colorLabel(o.color)}</span>
              </td>
              <td className="px-3 py-3 font-mono text-right text-ink-700">{o.games}</td>
              <td className={`px-3 py-3 font-mono text-right ${o.pointsDiff < 0 ? 'text-danger-strong' : 'text-success-strong'}`}>
                {percent(o.score)}
              </td>
              <td className="px-4 sm:px-5 py-3 font-mono text-right text-ink-700">{percent(o.expectedScore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
