'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  COORD_ROUND_SIZE,
  buildCoordinateRound,
  coordinateChoices,
  coordinateCombo,
  isCoordinateHit,
  type CoordinateAnswer,
  type CoordinateMode,
  type CoordinateOverview,
  type CoordinateQuestion,
  type CoordinateRoundOutcome,
  type CoordinateRoundSummary,
  type CoordinateSide,
} from '@chess-openings/domain'
import { finishCoordinateRoundAction } from '@/app/actions/coordinates.actions'
import { buttonClasses } from '@/components/ui'
import { NotebookSheet } from '@/components/notebook'
import { CoordinateBoard, type CoordinateMark } from './CoordinateBoard'
import { COORDINATES_PATH } from '@/lib/trail'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'

type Stage = 'setup' | 'playing' | 'saving' | 'done' | 'unsaved'

const RIGHT_MS = 350
const WRONG_MS = 900

// The full drill, optional: ten questions (two columns, two rows, six squares), one try each,
// "find the square" or "say the name", from either side. Quick right answers build a combo;
// the domain grades the round again and pays a small XP. No pass mark.
export function CoordinateDrill({ overview }: { overview: CoordinateOverview | null }) {
  const { t } = useI18n()
  const c = t.coordinates
  const d = c.drill
  const [mode, setMode] = useState<CoordinateMode>('find')
  const [side, setSide] = useState<CoordinateSide>('white')
  const [stage, setStage] = useState<Stage>('setup')
  const [questions, setQuestions] = useState<CoordinateQuestion[]>([])
  const [choices, setChoices] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<{ hit: boolean; ms: number }[]>([])
  const [marks, setMarks] = useState<ReadonlyMap<string, CoordinateMark>>(new Map())
  const [reveal, setReveal] = useState<CoordinateQuestion | null>(null)
  const [outcome, setOutcome] = useState<CoordinateRoundOutcome | null>(null)
  const [recent, setRecent] = useState<CoordinateRoundSummary[]>(overview?.recent ?? [])
  const answers = useRef<CoordinateAnswer[]>([])
  const shownAt = useRef(0)
  const roundId = useRef('')
  const busy = useRef(false)

  const start = useCallback(() => {
    const round = buildCoordinateRound()
    roundId.current = crypto.randomUUID()
    answers.current = []
    setQuestions(round)
    setChoices(coordinateChoices(round[0]))
    setIndex(0)
    setResults([])
    setMarks(new Map())
    setReveal(null)
    setOutcome(null)
    shownAt.current = Date.now()
    setStage('playing')
  }, [])

  const save = useCallback(async () => {
    setStage('saving')
    try {
      const send = () => finishCoordinateRoundAction(roundId.current, { kind: 'full', mode, side, answers: answers.current })
      const result = await send().catch(() => new Promise((resolve) => setTimeout(resolve, 1000)).then(send))
      if (!result) throw new Error('no session')
      setOutcome(result)
      setRecent((list) => [{ kind: 'full' as const, mode, side, correct: result.correct, total: result.total, bestCombo: result.bestCombo, at: new Date().toISOString() }, ...list].slice(0, 5))
      setStage('done')
    } catch {
      setStage('unsaved')
    }
  }, [mode, side])

  const answer = useCallback(
    (value: string) => {
      if (stage !== 'playing' || busy.current) return
      const question = questions[index]
      const hit = isCoordinateHit(question, value)
      const ms = Date.now() - shownAt.current
      answers.current = [...answers.current, { question, answer: value, ms }]
      setResults((r) => [...r, { hit, ms }])
      if (mode === 'find') setMarks(new Map([[value, hit ? 'right' : 'wrong']]))
      setReveal(question)
      busy.current = true
      setTimeout(
        () => {
          busy.current = false
          setMarks(new Map())
          setReveal(null)
          if (index + 1 >= COORD_ROUND_SIZE) {
            void save()
            return
          }
          setIndex(index + 1)
          setChoices(coordinateChoices(questions[index + 1]))
          shownAt.current = Date.now()
        },
        hit ? RIGHT_MS : WRONG_MS,
      )
    },
    [stage, questions, index, mode, save],
  )

  // "Say the name" by keyboard: the number keys pick the choices.
  useEffect(() => {
    if (stage !== 'playing' || mode !== 'name') return
    const onKey = (event: KeyboardEvent) => {
      const n = Number(event.key)
      if (n >= 1 && n <= choices.length) answer(choices[n - 1])
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage, mode, choices, answer])

  const question = stage === 'playing' ? questions[index] : null
  const last = results[results.length - 1]
  const { combo } = coordinateCombo(results)
  const lit = mode === 'name' && question ? question : reveal && !last?.hit ? reveal : null

  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(340px,440px)] @4xl:gap-10 @4xl:items-start">
      <figure className="m-0 flex justify-center min-w-0">
        <div className="w-full max-w-[max(15rem,calc(100dvh-25rem))] @4xl:max-w-[calc(100dvh-12rem)]">
          <CoordinateBoard orientation={side} onSquare={mode === 'find' ? answer : undefined} lit={lit} litLabel={!(mode === 'name' && stage === 'playing' && !reveal)} marks={marks} disabled={stage !== 'playing' || mode !== 'find'} />
        </div>
      </figure>
      <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-5 sm:px-8 @4xl:pt-7 @4xl:pb-7">
        {(stage === 'setup' || stage === 'done') && (
          <>
            {outcome && stage === 'done' ? (
              <div className="rise-in">
                <p className="font-display font-semibold text-[40px] leading-none text-ink-900 tabular-nums">{format(d.result, { correct: outcome.correct, total: outcome.total })}</p>
                <p className="mt-2 text-[17px] text-ink-700">
                  {format(d.bestCombo, { count: outcome.bestCombo })}
                  {outcome.xpEarned > 0 && <span className="ml-2 font-semibold text-brass-ink">{format(c.xp, { xp: outcome.xpEarned })}</span>}
                </p>
                {outcome.dailyCapReached && <p className="mt-1 text-[17px] text-ink-600">{c.dailyCap}</p>}
              </div>
            ) : (
              <p className="text-[17px] leading-relaxed text-ink-700">{d.lead}</p>
            )}
            <Choice label={d.mode} value={mode} options={(['find', 'name'] as const).map((m) => ({ value: m, label: d.modes[m] }))} onChange={setMode} />
            <Choice label={d.side} value={side} options={(['white', 'black'] as const).map((s) => ({ value: s, label: d.sides[s] }))} onChange={setSide} />
            <button type="button" onClick={start} className={buttonClasses({ size: 'lg', className: 'mt-5 w-full' })}>
              {stage === 'done' ? d.again : d.start}
            </button>
            {recent.length > 0 && (
              <div className="mt-5">
                <p className="text-caption font-semibold uppercase tracking-[0.08em] text-ink-600">{d.recent}</p>
                <p className="mt-1 flex flex-wrap gap-x-3 text-[17px] text-ink-700 tabular-nums">
                  {recent.map((r) => (
                    <span key={r.at}>{format(d.result, { correct: r.correct, total: r.total })}</span>
                  ))}
                </p>
              </div>
            )}
            <Link href={`${COORDINATES_PATH}?explicacao=1`} className="mt-4 inline-flex min-h-11 items-center text-[17px] text-accent underline-offset-4 hover:underline">
              {d.explain}
            </Link>
          </>
        )}

        {stage === 'playing' && question && (
          <>
            <p className="flex items-center justify-between text-[17px] font-semibold text-ink-600 tabular-nums">
              <span>{format(d.progress, { count: index + 1, total: COORD_ROUND_SIZE })}</span>
              {combo > 1 && <span className="text-brass-ink">{format(d.combo, { count: combo })}</span>}
            </p>
            <h2 className="mt-1 font-display font-semibold text-[30px] @4xl:text-[34px] leading-tight text-ink-900">
              {mode === 'find' ? format(d.prompts.find[question.kind], { target: question.target }) : d.prompts.name[question.kind]}
            </h2>
            {mode === 'name' && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {choices.map((choice, i) => (
                  <button
                    key={choice}
                    type="button"
                    onClick={() => answer(choice)}
                    className={cn(
                      buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-full font-display text-[24px]' }),
                      reveal && choice === reveal.target && 'outline-2 outline-accent',
                    )}
                  >
                    <span className="sr-only">{i + 1}. </span>
                    {choice}
                  </button>
                ))}
              </div>
            )}
            <p aria-live="polite" className={cn('mt-3 min-h-[2rem] text-[17px] font-semibold', last?.hit ? 'text-accent' : 'text-margin-ink')}>
              {reveal ? (last?.hit ? d.right : format(d.wrong, { target: reveal.target })) : ''}
            </p>
          </>
        )}

        {stage === 'saving' && <p className="py-6 text-[17px] text-ink-600">{c.saving}</p>}
        {stage === 'unsaved' && (
          <>
            <p className="text-[17px] text-margin-ink">{c.saveFailed}</p>
            <button type="button" onClick={() => void save()} className={buttonClasses({ size: 'lg', className: 'mt-4 w-full' })}>
              {c.retry}
            </button>
          </>
        )}
      </NotebookSheet>
    </div>
  )
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <fieldset className="mt-4">
      <legend className="text-caption font-semibold uppercase tracking-[0.08em] text-ink-600">{label}</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={o.value === value}
            onClick={() => onChange(o.value)}
            className={cn(
              'min-h-11 rounded-[8px] border px-3 text-[17px] font-semibold transition-colors',
              o.value === value ? 'border-accent bg-accent-soft text-ink-900' : 'border-border-subtle bg-surface-card text-ink-700 hover:bg-accent-soft/60',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
