'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  WARMUP_SIZE,
  buildWarmupRound,
  isCoordinateHit,
  warmupShowsHint,
  type CoordinateAnswer,
  type CoordinateQuestion,
  type CoordinateRoundOutcome,
  type TrailProgress,
} from '@chess-openings/domain'
import { finishCoordinateRoundAction } from '@/app/actions/coordinates.actions'
import { PhaseClosedNote, StepGoalNote, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { buttonClasses } from '@/components/ui'
import { NotebookSheet } from '@/components/notebook'
import { CoordinateBoard, type CoordinateMark } from './CoordinateBoard'
import { INTRO_SCREENS } from '@/lib/coordinates'
import { COORDINATES_PATH } from '@/lib/trail'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'

type Stage = { kind: 'intro'; index: number; solved: boolean } | { kind: 'warmup'; index: number } | { kind: 'saving' } | { kind: 'done'; outcome: CoordinateRoundOutcome } | { kind: 'unsaved' }

// How long a right tap stays on the board before the next square.
const RIGHT_MS = 450
const WRONG_MS = 700

// The trail's step "reading the squares": four short screens (letter, number, both, the other
// side), each proved with one tap, then five squares. Never a test: a miss only says where to
// look, two misses make the right square blink, and every round ends well.
export function ReadTheBoard({ trail }: { trail: TrailProgress | null }) {
  const { t, locale } = useI18n()
  const c = t.coordinates
  const [stage, setStage] = useState<Stage>({ kind: 'intro', index: 0, solved: false })
  const [questions] = useState<CoordinateQuestion[]>(() => buildWarmupRound())
  const [misses, setMisses] = useState(0)
  const [marks, setMarks] = useState<ReadonlyMap<string, CoordinateMark>>(new Map())
  const [feedback, setFeedback] = useState<'right' | 'miss' | null>(null)
  const answers = useRef<CoordinateAnswer[]>([])
  const shownAt = useRef(0)
  const roundId = useRef('')
  const busy = useRef(false)
  const continueButton = useRef<HTMLButtonElement>(null)
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)

  useEffect(() => {
    roundId.current = crypto.randomUUID()
  }, [])

  const save = useCallback(async () => {
    setStage({ kind: 'saving' })
    try {
      const send = () => finishCoordinateRoundAction(roundId.current, { kind: 'warmup', mode: 'find', side: 'white', answers: answers.current })
      const outcome = await send().catch(() => new Promise((resolve) => setTimeout(resolve, 1000)).then(send))
      if (!outcome) throw new Error('no session')
      setStage({ kind: 'done', outcome })
      void readTrail()
    } catch {
      setStage({ kind: 'unsaved' })
    }
  }, [readTrail])

  const startWarmup = useCallback(() => {
    setMisses(0)
    setMarks(new Map())
    setFeedback(null)
    shownAt.current = Date.now()
    setStage({ kind: 'warmup', index: 0 })
  }, [])

  const onSquare = useCallback(
    (square: string) => {
      if (busy.current) return
      if (stage.kind === 'intro') {
        if (stage.solved) return
        const screen = INTRO_SCREENS[stage.index]
        if (isCoordinateHit(screen.question, square)) {
          setMarks(new Map([[square, 'right']]))
          setFeedback('right')
          setStage({ ...stage, solved: true })
        } else {
          setMisses((m) => m + 1)
          setMarks(new Map([[square, 'wrong']]))
          setFeedback('miss')
        }
        return
      }
      if (stage.kind !== 'warmup') return
      const question = questions[stage.index]
      if (!isCoordinateHit(question, square)) {
        setMisses((m) => m + 1)
        setMarks(new Map([[square, 'wrong']]))
        setFeedback('miss')
        return
      }
      answers.current = [...answers.current.slice(0, stage.index), { question, answer: square, ms: Date.now() - shownAt.current, misses }]
      setMarks(new Map([[square, 'right']]))
      setFeedback('right')
      busy.current = true
      setTimeout(() => {
        busy.current = false
        setMarks(new Map())
        setFeedback(null)
        setMisses(0)
        if (stage.index + 1 >= WARMUP_SIZE) {
          void save()
          return
        }
        shownAt.current = Date.now()
        setStage({ kind: 'warmup', index: stage.index + 1 })
      }, RIGHT_MS)
    },
    [stage, questions, misses, save],
  )

  // A wrong mark fades so the board stays clean for the next try.
  useEffect(() => {
    if (feedback !== 'miss') return
    const timer = setTimeout(() => setMarks(new Map()), WRONG_MS)
    return () => clearTimeout(timer)
  }, [feedback, misses])

  // On a phone the button sits under the board: bring it into view once the tap proved the screen.
  const solved = stage.kind === 'intro' && stage.solved
  useEffect(() => {
    if (solved) continueButton.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [solved])

  const nextIntro = () => {
    if (stage.kind !== 'intro') return
    setMisses(0)
    setMarks(new Map())
    setFeedback(null)
    if (stage.index + 1 >= INTRO_SCREENS.length) startWarmup()
    else setStage({ kind: 'intro', index: stage.index + 1, solved: false })
  }

  const intro = stage.kind === 'intro' ? INTRO_SCREENS[stage.index] : null
  const question = stage.kind === 'warmup' ? questions[stage.index] : intro?.question ?? null
  const orientation = intro?.orientation ?? 'white'
  const hint = question && warmupShowsHint(misses) && !(stage.kind === 'intro' && stage.solved) ? question : null
  const lit = stage.kind === 'intro' && stage.solved ? intro?.question : null

  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(340px,440px)] @4xl:gap-10 @4xl:items-start">
      {/* Once the round is over the board has nothing more to say: on a phone the way on comes first. */}
      <figure className={cn('m-0 flex justify-center min-w-0', stage.kind === 'done' && '@max-4xl:hidden')}>
        <div className="w-full max-w-[max(15rem,calc(100dvh-25rem))] @4xl:max-w-[calc(100dvh-12rem)]">
          <CoordinateBoard orientation={orientation} onSquare={onSquare} lit={lit} blink={hint} marks={marks} disabled={stage.kind !== 'intro' && stage.kind !== 'warmup'} />
        </div>
      </figure>
      <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-5 sm:px-8 @4xl:pt-7 @4xl:pb-7">
        {intro && stage.kind === 'intro' && (
          <>
            <p className="text-[17px] font-semibold text-ink-600">{format(c.intro.label, { step: stage.index + 1, total: INTRO_SCREENS.length })}</p>
            <h2 className="mt-1 font-display font-semibold text-[26px] @4xl:text-[30px] leading-tight text-ink-900">{c.intro.screens[intro.key].title}</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{c.intro.screens[intro.key].body}</p>
            <p className="mt-3 font-display text-[21px] font-semibold leading-snug text-ink-900">{c.intro.screens[intro.key].task}</p>
            <p aria-live="polite" className={cn('mt-2 min-h-[3.2rem] text-[17px] leading-snug', stage.solved ? 'font-semibold text-accent' : 'text-margin-ink')}>
              {stage.solved ? c.intro.screens[intro.key].done : hint ? c.intro.hint : feedback === 'miss' ? c.intro.miss : ''}
            </p>
            <button ref={continueButton} type="button" onClick={nextIntro} disabled={!stage.solved} className={buttonClasses({ size: 'lg', className: 'mt-2 w-full' })}>
              {stage.index + 1 >= INTRO_SCREENS.length ? c.intro.start : c.intro.next}
            </button>
            {stage.index === 0 && (
              <button type="button" onClick={startWarmup} className="mt-3 min-h-11 w-full text-[17px] text-accent underline-offset-4 hover:underline">
                {c.intro.skip}
              </button>
            )}
          </>
        )}

        {stage.kind === 'warmup' && question && (
          <>
            <p className="text-[17px] font-semibold text-ink-600">{format(c.warmup.label, { count: stage.index + 1, total: WARMUP_SIZE })}</p>
            <h2 className="mt-1 font-display font-semibold text-[34px] @4xl:text-[40px] leading-tight text-ink-900">{format(c.warmup.prompt, { square: question.target })}</h2>
            <Dots count={WARMUP_SIZE} done={stage.index} />
            <p aria-live="polite" className={cn('mt-3 min-h-[3.2rem] text-[17px] leading-snug', feedback === 'right' ? 'font-semibold text-accent' : 'text-margin-ink')}>
              {feedback === 'right' ? c.warmup.right : hint ? c.warmup.hint : feedback === 'miss' ? c.warmup.miss : ''}
            </p>
          </>
        )}

        {stage.kind === 'saving' && <p className="py-6 text-[17px] text-ink-600">{c.saving}</p>}

        {stage.kind === 'unsaved' && (
          <>
            <p className="text-[17px] text-margin-ink">{c.saveFailed}</p>
            <button type="button" onClick={() => void save()} className={buttonClasses({ size: 'lg', className: 'mt-4 w-full' })}>
              {c.retry}
            </button>
          </>
        )}

        {stage.kind === 'done' && (
          <div className="rise-in">
            <h2 className="font-display font-semibold text-[28px] @4xl:text-[32px] leading-tight text-reward-strong">{c.warmup.doneTitle}</h2>
            <p className="mt-2 text-[17px] leading-relaxed text-ink-700">{c.warmup.doneBody}</p>
            <p className="mt-2 text-[17px] text-ink-700">
              {plural(locale, stage.outcome.correct, c.warmup.firstTry)}
              {stage.outcome.xpEarned > 0 && <span className="ml-2 font-semibold text-brass-ink">{format(c.xp, { xp: stage.outcome.xpEarned })}</span>}
            </p>
            {stage.outcome.dailyCapReached && <p className="mt-1 text-[17px] text-ink-600">{c.dailyCap}</p>}
            <div className="mt-5 flex flex-col gap-3">
              {onTrail && (
                <>
                  <StepGoalNote read={trailRead} />
                  <PhaseClosedNote read={trailRead} />
                  <TrailNextButton read={trailRead} className="w-full" />
                </>
              )}
              <Link href={COORDINATES_PATH} className={buttonClasses({ variant: onTrail ? 'secondary' : 'primary', size: onTrail ? 'md' : 'lg', className: 'w-full' })}>
                {c.warmup.more}
              </Link>
            </div>
          </div>
        )}
      </NotebookSheet>
    </div>
  )
}

function Dots({ count, done }: { count: number; done: number }) {
  return (
    <div aria-hidden className="mt-3 flex gap-2">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={cn('h-2.5 w-8 rounded-full', i < done ? 'bg-accent' : i === done ? 'bg-ink-500' : 'bg-ink-300')} />
      ))}
    </div>
  )
}
