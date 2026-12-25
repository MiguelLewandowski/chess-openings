'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { RUSH_DURATION_MS, RUSH_MAX_MISTAKES, type PuzzleCard, type PuzzleRushOutcome } from '@chess-openings/domain'
import { useGameStore } from '@/store/GameStore'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { finishRushAction, startRushAction } from '@/app/actions/puzzle.actions'
import { buttonClasses } from '@/components/ui'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { AUTO_ADVANCE_MS } from '@/lib/timing'
import { sounds } from '@/lib/sound'
import { INITIAL_RUSH, rushAnswer, watchRushAnswer, type RushState } from '@/lib/rush-run'
import { cn } from '@/lib/cn'
import { PuzzleStage } from './PuzzleStage'
import { RushReview } from './RushReview'

type Phase = 'ready' | 'loading' | 'playing' | 'over' | 'review'
// A short pause on each answer, so the student sees it before the next puzzle comes in.
const BETWEEN_MS = 350

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

interface Run {
  id: string
  puzzles: PuzzleCard[]
}

// The quick mode: 3 minutes on the clock, a wrong move is a strike, three strikes end it. "Start"
// opens the run on the API, which stores when and which puzzles it served (the finish is checked
// against them); the puzzles come in one batch, so the clock never waits for the network.
export function PuzzleRush() {
  const { t, locale } = useI18n()
  const r = t.puzzle.rushPlay
  const [phase, setPhase] = useState<Phase>('ready')
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState<Run | null>(null)
  const [score, setScore] = useState<RushState>(INITIAL_RUSH)
  const [shown, setShown] = useState(0)
  const [left, setLeft] = useState(RUSH_DURATION_MS)
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null)
  const [ending, setEnding] = useState<'time' | 'strikes' | null>(null)
  const [outcome, setOutcome] = useState<PuzzleRushOutcome | null>(null)
  const [missed, setMissed] = useState<PuzzleCard[]>([])
  const endsAt = useRef(0)
  // The score the answers fold into, read synchronously by the store's callback.
  const scoreRef = useRef<RushState>(INITIAL_RUSH)
  const mainButton = useRef<HTMLButtonElement>(null)

  const setupExercise = useGameStore((s) => s.setupExercise)
  const status = useGameStore((s) => s.status)
  const playNextMove = useGameStore((s) => s.playNextMove)
  useOpponentReveal()
  usePracticeSounds()

  const card = phase === 'playing' && run ? (run.puzzles[shown] ?? null) : null

  const finish = useCallback((why: 'time' | 'strikes') => {
    setPhase('over')
    setEnding(why)
  }, [])

  // One puzzle on the board at a time, and one answer counted for it (see watchRushAnswer): the
  // answer moves the score at once, the next puzzle comes after a short pause.
  useEffect(() => {
    if (!card || !run) return
    const exerciseId = `${run.id}:${card.id}`
    setupExercise(card.fen, card.moves, { exerciseId, playerColor: card.playerColor, autoPlayFirst: true })
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = watchRushAnswer(exerciseId, (right) => {
      const next = rushAnswer(scoreRef.current, right, run.puzzles.length)
      scoreRef.current = next
      setScore(next)
      setFlash(right ? 'right' : 'wrong')
      if (!right) setMissed((cards) => [...cards, card])
      timer = setTimeout(() => {
        setFlash(null)
        if (next.over === 'strikes') finish('strikes')
        else if (next.over === 'out') finish('time')
        else setShown(next.index)
      }, BETWEEN_MS)
    })
    return () => {
      stop()
      if (timer) clearTimeout(timer)
    }
  }, [card, run, setupExercise, finish])

  useEffect(() => {
    if (status !== 'waiting') return
    const timer = setTimeout(playNextMove, AUTO_ADVANCE_MS / 2)
    return () => clearTimeout(timer)
  }, [status, playNextMove])

  // The clock, checked four times a second against the end time (a throttled tab catches up).
  useEffect(() => {
    if (phase !== 'playing') return
    const timer = setInterval(() => {
      const remaining = endsAt.current - Date.now()
      setLeft(remaining)
      if (remaining <= 0) finish('time')
    }, 250)
    return () => clearInterval(timer)
  }, [phase, finish])

  // Sent once per run, when the phase turns: the score is final then. The settled chord that ends
  // a game against the bot closes the run too, so the clock running out is heard.
  const sent = useRef<string | null>(null)
  useEffect(() => {
    if (phase !== 'over' || !run || sent.current === run.id) return
    sent.current = run.id
    sounds.gameEnd()
    finishRushAction(run.id, score.score)
      .then(setOutcome)
      .catch(() => setOutcome(null))
    mainButton.current?.focus({ preventScroll: true })
  }, [phase, run, score.score])

  const start = async () => {
    setPhase('loading')
    setFailed(false)
    const opened = await startRushAction().catch(() => null)
    if (!opened || opened.puzzles.length === 0) {
      setPhase('ready')
      setFailed(true)
      return
    }
    endsAt.current = Date.now() + RUSH_DURATION_MS
    setRun({ id: opened.runId, puzzles: opened.puzzles })
    scoreRef.current = INITIAL_RUSH
    setScore(INITIAL_RUSH)
    setShown(0)
    setLeft(RUSH_DURATION_MS)
    setMissed([])
    setEnding(null)
    setOutcome(null)
    setPhase('playing')
  }

  if (phase === 'review') return <RushReview cards={missed} onEnd={() => setPhase('over')} />

  const counters = (
    <dl className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[17px] text-ink-700">
      <div>
        <dt className="sr-only">{r.time}</dt>
        <dd className={cn('font-display text-[40px] font-semibold leading-none tabular-nums @4xl:text-[52px]', left < 30_000 ? 'text-margin-ink' : 'text-ink-900')}>{clock(left)}</dd>
      </div>
      <div className="flex items-baseline gap-2">
        <dt>{r.score}</dt>
        <dd className="font-display text-[28px] font-semibold leading-none tabular-nums text-ink-900">{score.score}</dd>
      </div>
      <div className="flex items-center gap-2">
        <dt>{r.strikes}</dt>
        <dd className="flex gap-1.5">
          <span className="sr-only">{`${score.strikes}/${RUSH_MAX_MISTAKES}`}</span>
          {Array.from({ length: RUSH_MAX_MISTAKES }, (_, i) => (
            <span key={i} aria-hidden className="grid h-6 w-6 place-items-center rounded-[3px] border-2 border-pen text-[24px] font-bold leading-none text-margin-ink">
              {i < score.strikes ? '×' : ''}
            </span>
          ))}
        </dd>
      </div>
    </dl>
  )

  return (
    <PuzzleStage atRest>
      {/* Before the clock runs and after it stops, the sentence says it all. */}
      {phase === 'playing' && counters}
      {(phase === 'ready' || phase === 'loading') && (
        <div>
          <p className="font-display text-[26px] leading-snug text-ink-900 @4xl:text-[30px]">{r.ready}</p>
          {failed && <p className="mt-2 text-[17px] text-margin-ink">{r.startFailed}</p>}
          <button type="button" onClick={() => void start()} disabled={phase === 'loading'} className={buttonClasses({ size: 'lg', className: 'mt-6 w-full' })}>
            {phase === 'loading' ? r.loading : r.start}
          </button>
        </div>
      )}

      {phase === 'playing' && (
        <>
          <p aria-live="polite" className={cn('mt-6 min-h-8 font-display text-[22px]', flash === 'right' ? 'text-accent' : flash === 'wrong' ? 'text-margin-ink' : 'text-ink-900')}>
            {flash === 'right' ? r.right : flash === 'wrong' ? r.wrong : card ? t.puzzle.trainer.playAs[card.playerColor] : ''}
          </p>
          <KeyboardMove />
        </>
      )}

      {phase === 'over' && (
        <div aria-live="polite">
          <p className="text-[17px] text-ink-600">
            {ending === 'strikes' ? r.struckOut : r.timeUp}
            {outcome && <> · {format(r.best, { best: outcome.best })}</>}
          </p>
          <p className="mt-1 font-display font-semibold text-[30px] leading-tight text-ink-900">{plural(locale, score.score, r.result)}</p>
          {outcome?.newBest && <p className="habit-pop mt-2 font-semibold text-[19px] text-brass-ink">{r.newBest}</p>}
          <div className="mt-3 flex flex-col gap-2 sm:mt-5 sm:gap-3">
            {missed.length > 0 && (
              <button ref={mainButton} type="button" onClick={() => setPhase('review')} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
                {plural(locale, missed.length, r.review)}
              </button>
            )}
            <button
              ref={missed.length > 0 ? undefined : mainButton}
              type="button"
              onClick={() => void start()}
              className={buttonClasses({ variant: missed.length > 0 ? 'secondary' : 'primary', size: 'lg', className: 'w-full' })}
            >
              {r.again}
            </button>
            {/* On a phone the way back is already at the top of the page. */}
            <Link href="/treino" className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-full max-sm:hidden' })}>
              {t.puzzle.trainer.backToTraining}
            </Link>
          </div>
        </div>
      )}
    </PuzzleStage>
  )
}
