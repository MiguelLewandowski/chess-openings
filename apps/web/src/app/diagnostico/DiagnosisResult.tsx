import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { CourseDeviation, GamePlatform, OpeningDiagnosis, OpeningStat, OpeningWeakness } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { ShareActions } from './ShareActions'
import { PointsChart } from './PointsChart'
import { chooseHighlight, diagnosisPath, formatPoints } from '@/lib/diagnosis-visual'
import {
  PLATFORM_LABEL,
  colorLabel,
  courseHref,
  deviationParts,
  evaluationSentence,
  fenAfterMoves,
  marginSentence,
  numberedLine,
  openingLabel,
  partialSentence,
  scoreSentence,
} from '@/lib/diagnosis'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { buttonClasses } from '@/components/ui'
import { GuestEntryButton } from '@/components/GuestButton'
import { VISUAL_COPY } from '@/lib/diagnosis-visual-copy'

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

export default async function DiagnosisResult({
  platform,
  username,
  signedIn,
}: {
  platform: GamePlatform
  username: string
  signedIn: boolean
}) {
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

  return <Diagnosis diagnosis={outcome.diagnosis} signedIn={signedIn} />
}

function Diagnosis({ diagnosis, signedIn }: { diagnosis: OpeningDiagnosis; signedIn: boolean }) {
  const { gamesAnalyzed, weaknesses, strengths, firstGameAt, lastGameAt } = diagnosis
  const where = PLATFORM_LABEL[diagnosis.platform]
  const partial = partialSentence(diagnosis)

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

  const highlight = chooseHighlight(diagnosis)
  const path = diagnosisPath(diagnosis.platform, diagnosis.username)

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
      {partial && (
        <p className="mt-4 max-w-2xl rounded-[10px] border border-border-default bg-surface-sunken px-4 py-3 text-[15px] text-ink-700 leading-relaxed">
          {partial}
        </p>
      )}

      <h2 id="resultado" className="pt-6 max-w-3xl font-display font-semibold text-[32px] sm:text-[48px] leading-[1.08] text-ink-900 text-balance">
        {highlight.sentence}
      </h2>
      {highlight.detail && (
        <p className="mt-4 max-w-2xl text-[16px] sm:text-[17px] text-ink-700 leading-relaxed">
          {highlight.detail} {highlight.confidence}
        </p>
      )}
      {highlight.kind === 'none' && (
        <p className="mt-4 max-w-2xl text-[16px] text-ink-500 leading-relaxed">
          Em nenhuma abertura com pelo menos {diagnosis.minGames} partidas o seu resultado ficou abaixo do previsto pelo
          rating por mais do que o acaso explica. O gráfico abaixo mostra cada uma.
        </p>
      )}
      <ShareActions path={path} imageHref={`${path}/cartao?formato=retrato`} fileName={`diagnostico-${diagnosis.username}.png`} />

      <PointsChart openings={diagnosis.openings} />

      {weaknesses.length > 0 && (
        <>
          <h3 className="pt-16 font-display font-semibold text-[28px] sm:text-[34px] leading-tight">{VISUAL_COPY.weaknessesTitle}</h3>
          <ol className="mt-6 space-y-6">
            {weaknesses.map((weakness) => (
              <WeaknessCard key={`${weakness.family}-${weakness.color}`} weakness={weakness} signedIn={signedIn} />
            ))}
          </ol>
        </>
      )}

      {strengths.length > 0 && (
        <>
          <h3 className="pt-16 font-display font-semibold text-[28px] sm:text-[34px] leading-tight">{VISUAL_COPY.strengthsTitle}</h3>
          <ul className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
            {strengths.map((strength) => (
              <StrengthCard key={`${strength.family}-${strength.color}`} strength={strength} />
            ))}
          </ul>
        </>
      )}

      <details className="mt-12 rounded-[14px] border border-border-default bg-surface-card">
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
            Só vira ponto fraco (ou forte) a abertura com pelo menos {diagnosis.minGames} partidas e uma diferença maior do
            que o acaso costuma produzir. A margem de erro mostra quanto o número ainda pode mudar com mais partidas.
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

function StrengthCard({ strength }: { strength: OpeningStat }) {
  const { name } = openingLabel(strength.family)
  return (
    <li className="rounded-[16px] border border-border-default bg-surface-card p-5 sm:p-6">
      <p className="font-display font-semibold text-[22px] leading-tight text-ink-900">
        {name}, {colorLabel(strength.color)}
      </p>
      <p className="mt-2 text-[15px] text-ink-700 leading-relaxed">
        <span className="font-display oldstyle-nums text-[20px] text-ink-900">{formatPoints(strength.pointsDiff, { signed: true })}</span>{' '}
        {VISUAL_COPY.strengthPoints(strength.games)}
      </p>
      <ScoreBars score={strength.score} expected={strength.expectedScore} tone="above" />
      <p className="mt-3 text-[13px] text-ink-500 leading-relaxed">{marginSentence(strength)}</p>
    </li>
  )
}

function WeaknessCard({ weakness, signedIn }: { weakness: OpeningWeakness; signedIn: boolean }) {
  const { name } = openingLabel(weakness.family)
  const deviation = weakness.course?.deviation ?? null
  const boardLine = deviation ? deviation.line : weakness.typicalLine

  return (
    <li className="rounded-[16px] border border-border-default bg-surface-card shadow-sm overflow-hidden">
      <div className="p-5 sm:p-7 grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_220px] gap-6 md:gap-8">
        <div className="min-w-0">
          <h3 className="font-display font-semibold text-[26px] sm:text-[30px] leading-tight">
            {name}, {colorLabel(weakness.color)}
          </h3>
          <p className="mt-3 text-[16px] sm:text-[17px] text-ink-800 leading-relaxed">{scoreSentence(weakness)}</p>

          <ScoreBars score={weakness.score} expected={weakness.expectedScore} tone="below" />

          <p className="mt-4 text-[14px] text-ink-500 leading-relaxed">{marginSentence(weakness)}</p>
          {weakness.evaluation && (
            <p className="mt-2 text-[14px] text-ink-500 leading-relaxed">{evaluationSentence(weakness.evaluation)}</p>
          )}
        </div>

        {boardLine.length > 0 && (
          <figure className="w-full max-w-[260px] md:max-w-none mx-auto md:mx-0">
            <MiniBoard
              fen={fenAfterMoves(boardLine)}
              orientation={weakness.color}
              label={`Posição depois de ${numberedLine(boardLine)}`}
            />
            <figcaption className="mt-2 text-[13px] text-ink-500 leading-snug">
              {deviation ? 'Onde você sai da linha do curso: ' : 'Posição típica das suas partidas: '}
              <span className="moves text-ink-800">{numberedLine(boardLine)}</span>
              {deviation && <DeviationMoves deviation={deviation} />}
            </figcaption>
          </figure>
        )}
      </div>

      <CourseBox weakness={weakness} signedIn={signedIn} />
    </li>
  )
}

function DeviationMoves({ deviation }: { deviation: CourseDeviation }) {
  const parts = deviationParts(deviation)
  return (
    <span className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[14px]">
      <span className="text-ink-500">{VISUAL_COPY.youPlay}</span>
      <span className="moves text-chart-below font-semibold">{parts.played}</span>
      <span className="text-ink-500">{VISUAL_COPY.courseplays}</span>
      <span className="moves text-accent font-semibold">{parts.course}</span>
    </span>
  )
}

function ScoreBars({ score, expected, tone }: { score: number; expected: number; tone: 'below' | 'above' }) {
  const rows = [
    { label: 'Você fez', value: score, bar: tone === 'below' ? 'bg-chart-below' : 'bg-chart-above' },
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
          <dd className="font-display oldstyle-nums text-[19px] leading-none text-ink-900 text-right">{percent(row.value)}</dd>
        </div>
      ))}
    </dl>
  )
}

function CourseBox({ weakness, signedIn }: { weakness: OpeningWeakness; signedIn: boolean }) {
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
        <p className="text-[14px] font-semibold text-accent">{VISUAL_COPY.theFix}</p>
        <p className="font-display font-semibold text-[22px] text-ink-900 leading-tight">{course.name}</p>
        <p className="text-[14px] text-ink-600 mt-1 leading-relaxed">
          As linhas do curso começam do mesmo jeito que {course.coveredGames} das suas {weakness.games} partidas nesta abertura.
          {course.deviation && <> <Deviation deviation={course.deviation} /></>}
        </p>
      </div>
      {signedIn ? (
        <Link href={courseHref(course)} className={buttonClasses({ className: 'shrink-0' })}>
          Ver o curso
          <ArrowRight className="w-4 h-4" />
        </Link>
      ) : (
        // Without a session the course page would send the visitor to the login and lose the
        // click: enter as a guest and land on the course.
        <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-1.5">
          <GuestEntryButton label="Ver o curso" variant="primary" next={courseHref(course)} />
          <p className="text-[12px] text-ink-500">Entra como visitante, sem cadastro.</p>
        </div>
      )}
    </div>
  )
}

function Deviation({ deviation }: { deviation: CourseDeviation }) {
  const parts = deviationParts(deviation)
  return (
    <>
      Em {parts.games} você saiu da linha do curso em <span className="moves">{parts.played}</span>; o curso joga{' '}
      <span className="moves">{parts.course}</span>.
    </>
  )
}

function OpeningsTable({ openings }: { openings: OpeningStat[] }) {
  return (
    <div className="overflow-x-auto border-t border-border-subtle">
      <table className="w-full text-left text-[14px]">
        <thead className="bg-surface-sunken text-[13px] text-ink-600">
          <tr>
            <th className="px-4 sm:px-5 py-3 font-semibold">Abertura</th>
            <th className="px-3 py-3 font-semibold text-right">Partidas</th>
            <th className="px-3 py-3 font-semibold text-right">Você</th>
            <th className="px-4 sm:px-5 py-3 font-semibold text-right">Esperado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {openings.map((o) => (
            <tr key={`${o.family}-${o.color}`}>
              <td className="px-4 sm:px-5 py-3 text-ink-900">
                {openingLabel(o.family).name} <span className="text-ink-400">{colorLabel(o.color)}</span>
              </td>
              <td className="px-3 py-3 font-display oldstyle-nums text-[17px] text-right text-ink-700">{o.games}</td>
              <td className={`px-3 py-3 font-display oldstyle-nums text-[17px] text-right ${o.pointsDiff < 0 ? 'text-danger-strong' : 'text-success-strong'}`}>
                {percent(o.score)}
              </td>
              <td className="px-4 sm:px-5 py-3 font-display oldstyle-nums text-[17px] text-right text-ink-700">{percent(o.expectedScore)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
