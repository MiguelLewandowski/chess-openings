'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { RUSH_DURATION_MS, RUSH_MAX_MISTAKES, type PuzzleCard, type PuzzleRushOutcome } from '@chess-openings/domain'
import { useGameStore } from '@/store/GameStore'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { finishRushAction } from '@/app/actions/puzzle.actions'
import { buttonClasses } from '@/components/ui'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { AUTO_ADVANCE_MS } from '@/lib/timing'
import { cn } from '@/lib/cn'
import { PuzzleCredit, PuzzleStage } from './PuzzleStage'

type Phase = 'ready' | 'playing' | 'over'
// A short pause on each answer, so the student sees it before the next puzzle comes in.
const BETWEEN_MS = 350

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// The quick mode: 3 minutes on the clock, a wrong move is a strike, three strikes end it. The
// puzzles come in one batch, climbing from easy, so the clock never waits for the network.
export function PuzzleRush({ puzzles, best, autoStart = false }: { puzzles: PuzzleCard[]; best: number; autoStart?: boolean }) {
  const { t, locale } = useI18n()
  const router = useRouter()
  const r = t.puzzle.rushPlay
  const [phase, setPhase] = useState<Phase>('ready')
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [strikes, setStrikes] = useState(0)
  const [left, setLeft] = useState(RUSH_DURATION_MS)
  const [flash, setFlash] = useState<'right' | 'wrong' | null>(null)
  const [ending, setEnding] = useState<'time' | 'strikes' | null>(null)
  const [outcome, setOutcome] = useState<PuzzleRushOutcome | null>(null)
  const endsAt = useRef(0)
  const runId = useRef('')
  const answered = useRef(false)
  const againButton = useRef<HTMLButtonElement>(null)

  const setupExercise = useGameStore((s) => s.setupExercise)
  const status = useGameStore((s) => s.status)
  const mistakes = useGameStore((s) => s.mistakes)
  const playNextMove = useGameStore((s) => s.playNextMove)
  useOpponentReveal()
  usePracticeSounds()

  const card = puzzles[index] ?? null

  useEffect(() => {
    if (phase !== 'playing' || !card) return
    answered.current = false
    setupExercise(card.fen, card.moves, { exerciseId: `${runId.current}:${card.id}`, playerColor: card.playerColor, autoPlayFirst: true })
  }, [phase, card, setupExercise])

  useEffect(() => {
    if (status !== 'waiting') return
    const timer = setTimeout(playNextMove, AUTO_ADVANCE_MS / 2)
    return () => clearTimeout(timer)
  }, [status, playNextMove])

  const finish = useCallback((why: 'time' | 'strikes') => {
    setPhase('over')
    setEnding(why)
  }, [])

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

  const advance = useCallback(
    (right: boolean) => {
      if (answered.current) return
      answered.current = true
      setFlash(right ? 'right' : 'wrong')
      const nextScore = right ? score + 1 : score
      const nextStrikes = right ? strikes : strikes + 1
      setScore(nextScore)
      setStrikes(nextStrikes)
      setTimeout(() => {
        setFlash(null)
        if (nextStrikes >= RUSH_MAX_MISTAKES) return finish('strikes')
        if (index + 1 >= puzzles.length) return finish('time')
        setIndex(index + 1)
      }, BETWEEN_MS)
    },
    [score, strikes, index, puzzles.length, finish],
  )

  // A wrong move is a strike right away (as in Puzzle Rush); a finished line is a point.
  useEffect(() => {
    if (phase !== 'playing') return
    if (mistakes > 0) advance(false)
    else if (status === 'completed') advance(true)
  }, [phase, mistakes, status, advance])

  useEffect(() => {
    if (phase !== 'over') return
    finishRushAction(score, runId.current)
      .then(setOutcome)
      .catch(() => setOutcome(null))
    againButton.current?.focus({ preventScroll: true })
    // Sent once per run: the score is final when the phase turns.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const start = useCallback(() => {
    runId.current = crypto.randomUUID()
    endsAt.current = Date.now() + RUSH_DURATION_MS
    setIndex(0)
    setScore(0)
    setStrikes(0)
    setLeft(RUSH_DURATION_MS)
    setEnding(null)
    setOutcome(null)
    setPhase('playing')
  }, [])

  // "Play again" asks the page for a fresh batch, which mounts a new run that starts on its own.
  const started = useRef(false)
  useEffect(() => {
    if (!autoStart || started.current || puzzles.length === 0) return
    started.current = true
    start()
  }, [autoStart, puzzles.length, start])

  const counters = (
    <dl className="grid grid-cols-3 gap-2 text-center">
      {[
        { label: r.time, value: clock(left), urgent: phase === 'playing' && left < 30_000 },
        { label: r.score, value: String(score), gain: true },
        { label: r.strikes, value: `${strikes}/${RUSH_MAX_MISTAKES}`, urgent: strikes > 0 },
      ].map((c) => (
        <div key={c.label} className="rounded-[6px] bg-surface-sunken px-2 py-2">
          <dt className="text-[14px] text-ink-600">{c.label}</dt>
          <dd className={cn('font-display font-semibold text-[28px] tabular-nums leading-tight', c.urgent ? 'text-margin-ink' : c.gain ? 'text-brass-ink' : 'text-ink-900')}>
            {c.value}
          </dd>
        </div>
      ))}
    </dl>
  )

  return (
    <PuzzleStage>
      {counters}
      {phase === 'ready' && (
        <div className="mt-6">
          <p className="font-display text-[22px] leading-snug text-ink-900">{r.ready}</p>
          {best > 0 && <p className="mt-2 text-[17px] text-ink-600">{format(r.best, { best })}</p>}
          <button type="button" onClick={start} disabled={puzzles.length === 0} className={buttonClasses({ size: 'lg', className: 'mt-6 w-full' })}>
            {r.start}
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
        <div className="mt-6" aria-live="polite">
          <p className="text-[17px] text-ink-600">{ending === 'strikes' ? r.struckOut : r.timeUp}</p>
          <p className="mt-1 font-display font-semibold text-[30px] leading-tight text-ink-900">{plural(locale, score, r.result)}</p>
          {outcome?.newBest && <p className="habit-pop mt-2 font-semibold text-[19px] text-brass-ink">{r.newBest}</p>}
          {outcome && outcome.xpEarned > 0 && (
            <p className="mt-1 font-semibold text-[17px] text-brass-ink">{format(t.puzzle.trainer.xp, { xp: outcome.xpEarned })}</p>
          )}
          {outcome && <p className="mt-1 text-[17px] text-ink-600">{format(r.best, { best: outcome.best })}</p>}
          <div className="mt-6 flex flex-col gap-3">
            <button ref={againButton} type="button" onClick={() => router.push(`/treino/rapido?r=${Date.now()}`)} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
              {r.again}
            </button>
            <Link href="/treino" className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'w-full' })}>
              {t.puzzle.trainer.backToTraining}
            </Link>
          </div>
        </div>
      )}
      <PuzzleCredit />
    </PuzzleStage>
  )
}
