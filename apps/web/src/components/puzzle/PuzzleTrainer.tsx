'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Lightbulb } from 'lucide-react'
import { PUZZLE_RATING_SHOWN_FROM, TRAIL_PUZZLE_THEMES, puzzleRatingShown, puzzleResult, type PuzzleAttemptOutcome, type PuzzleCard, type PuzzleNext, type PuzzlePlayerSummary, type PuzzleSource, type TrailProgress, type TrailStepView } from '@chess-openings/domain'
import { PhaseClosedNote, StepGoalNote, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { useGameStore } from '@/store/GameStore'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import { answerPuzzleAction, nextPuzzleAction } from '@/app/actions/puzzle.actions'
import { Button, buttonClasses } from '@/components/ui'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { isTypingTarget } from '@/lib/lesson-reader'
import { AUTO_ADVANCE_MS } from '@/lib/timing'
import { cn } from '@/lib/cn'
import { DrillAction } from '@/components/drill/DrillStage'
import { PuzzleStage, puzzleSourceLabel } from './PuzzleStage'

type Phase = 'playing' | 'saving' | 'done' | 'unsaved'

// The training run: one puzzle after another from the chosen source, the rating moving on
// screen after each answer. The board plays like a lesson practice (same store, same keyboard
// input). Each puzzle comes with its solution, as on Lichess: the board checks every move on the
// spot, with no round trip. So the browser could read the answer; what keeps it from becoming an
// XP farm is on the API (only served puzzles count, not faster than 2 s, a daily XP cap, rated
// once). Of the database only the puzzle on the board and the next one reach the browser.
export function PuzzleTrainer({
  initial,
  player,
  source: initialSource,
  theme,
  fromTrail = false,
  trail,
}: {
  initial: PuzzleCard | null
  player: PuzzlePlayerSummary
  source: PuzzleSource
  theme?: string
  // Opened from the trail, even when the trail itself could not be read.
  fromTrail?: boolean
  // Opened as a step of the beginner trail: once its goal is met, the way on is the next step.
  trail?: TrailProgress | null
}) {
  const { t, locale } = useI18n()
  const p = t.puzzle.trainer
  const [card, setCard] = useState<PuzzleCard | null>(initial)
  // The puzzle of the day is one: after it the run goes on with the adaptive training.
  const [source, setSource] = useState<PuzzleSource>(initialSource)
  const [rating, setRating] = useState(player.rating)
  const [rated, setRated] = useState(player.ratedAttempts)
  const [phase, setPhase] = useState<Phase>('playing')
  const [outcome, setOutcome] = useState<PuzzleAttemptOutcome | null>(null)
  const [upcoming, setUpcoming] = useState<Promise<PuzzleNext | null> | null>(null)
  const [noAnswer, setNoAnswer] = useState(false)
  const attemptId = useRef<string>('')
  const nextButton = useRef<HTMLButtonElement>(null)
  const onward = useRef<HTMLDivElement>(null)
  const { read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  // A block of the trail is what a beginner is counting: ten right, not a rating they do not have.
  const onBlock = fromTrail && (TRAIL_PUZZLE_THEMES as readonly string[]).includes(theme ?? '')
  const block = onBlock ? blockStep(trailRead?.after ?? trail, theme) : undefined
  const goalMet = (trailRead?.advance.doneSteps.length ?? 0) > 0

  const setupExercise = useGameStore((s) => s.setupExercise)
  const status = useGameStore((s) => s.status)
  const playNextMove = useGameStore((s) => s.playNextMove)
  useOpponentReveal()
  usePracticeSounds()

  useEffect(() => {
    if (!card) return
    attemptId.current = crypto.randomUUID()
    // The first move is the opponent's mistake: it is played on its own, then the student answers.
    setupExercise(card.fen, card.moves, { exerciseId: card.id, playerColor: card.playerColor, autoPlayFirst: true })
  }, [card, setupExercise])

  useEffect(() => {
    if (status !== 'waiting') return
    const timer = setTimeout(playNextMove, AUTO_ADVANCE_MS)
    return () => clearTimeout(timer)
  }, [status, playNextMove])

  const nextSource: PuzzleSource = source === 'daily' ? 'adaptive' : source
  const fetchNext = useCallback(
    () => nextPuzzleAction(nextSource, nextSource === 'theme' ? theme : undefined, card?.id).catch(() => null),
    [nextSource, theme, card?.id],
  )

  // The line is done: the answer goes to the API, and the next puzzle is asked for meanwhile.
  // Read from the store's own change, once per puzzle (the attempt id is the guard).
  const saved = useRef<string>('')
  useEffect(
    () =>
      useGameStore.subscribe((next, prev) => {
        if (!card || next.status !== 'completed' || prev.status === 'completed' || next.exerciseId !== card.id) return
        if (saved.current === attemptId.current) return
        saved.current = attemptId.current
        const { mistakes, pieceHints, revealedMoves } = next
        setPhase('saving')
        answerPuzzleAction(card.id, { mistakes, pieceHints, revealedMoves }, attemptId.current, source)
          .then((answer) => {
            if (!answer) throw new Error('no session')
            setOutcome(answer)
            setRating(answer.ratingAfter)
            if (answer.rated) setRated((n) => n + 1)
            setPhase('done')
            void readTrail()
          })
          .catch(() => setPhase('unsaved'))
          .finally(() => setUpcoming(fetchNext()))
      }),
    [card, source, fetchNext, readTrail],
  )

  const goNext = useCallback(async () => {
    setNoAnswer(false)
    // Asked again when the one asked ahead got no answer: that is not the end of the puzzles.
    const next = (await upcoming) ?? (await fetchNext())
    setUpcoming(null)
    if (!next) return setNoAnswer(true)
    setOutcome(null)
    setSource(nextSource)
    setPhase('playing')
    setCard(next.puzzle)
  }, [upcoming, fetchNext, nextSource])

  // The green button gets the focus (the keyboard and the screen reader land on it), and Enter takes
  // it from anywhere but a text field. When the puzzle closes the step of the trail, green is the
  // next step, which arrives a moment later: the focus moves on to it.
  const finished = phase === 'done' || phase === 'unsaved'
  useEffect(() => {
    if (!finished) return
    const green = (goalMet && onward.current?.querySelector<HTMLElement>('[data-trail-next]')) || nextButton.current
    green?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.defaultPrevented || isTypingTarget(event.target as HTMLElement | null)) return
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return
      event.preventDefault()
      green?.click()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [finished, goalMet])

  if (!card) {
    return (
      <div className="mx-auto max-w-[60ch] py-10 text-center">
        <p className="font-display text-[22px] text-ink-900">{p.noneLeft}</p>
        <Link href="/treino" className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
          {p.backToTraining}
        </Link>
      </div>
    )
  }

  return (
    <PuzzleStage>
      <p className="text-caption font-semibold text-ink-600">
        {puzzleSourceLabel(t, source, theme)}
        {!onBlock && <span className="font-normal text-ink-500"> · {format(p.puzzleRating, { rating: formatNumber(locale, card.rating) })}</span>}
      </p>
      {onBlock ? block && <BlockLine step={block} /> : <RatingLine rating={rating} rated={rated} outcome={outcome} />}

      <Status phase={phase} outcome={outcome} card={card} rated={rated} showRating={!onBlock} />

      {finished ? (
        <>
          {goalMet && (
            <div className="mt-4">
              <StepGoalNote read={trailRead} />
              <PhaseClosedNote read={trailRead} />
            </div>
          )}
          <DrillAction className="mt-2 @4xl:mt-4">
            {noAnswer && <p role="alert" className="mb-2 text-[17px] text-margin-ink">{t.errors.noAnswer}</p>}
            <div ref={onward} className="flex flex-col gap-2">
              {goalMet && <TrailNextButton read={trailRead} className="w-full" />}
              <button ref={nextButton} type="button" onClick={() => void goNext()} className={buttonClasses({ size: 'lg', variant: goalMet ? 'secondary' : 'primary', className: 'w-full' })}>
                {noAnswer ? t.errors.route.retry : p.next}
              </button>
            </div>
          </DrillAction>
          <p className="text-caption text-ink-500">
            {!goalMet && <>{p.nextKey} · </>}
            <a href={`https://lichess.org/training/${card.lichessId}`} target="_blank" rel="noreferrer" className="link-pen">
              {p.lichess}
            </a>
          </p>
        </>
      ) : (
        <HintButton disabled={phase !== 'playing'} />
      )}

      {phase === 'playing' && <KeyboardMove />}
    </PuzzleStage>
  )
}

function blockStep(trail: TrailProgress | null | undefined, theme: string | undefined): TrailStepView | undefined {
  return trail?.phases.flatMap((phase) => phase.steps).find((step) => step.to.kind === 'puzzles' && step.to.theme === theme)
}

// How far the block of the trail is, in the rating's place. Read out on its own when it changes.
function BlockLine({ step: { current, target } }: { step: TrailStepView }) {
  const { t } = useI18n()
  return (
    <p aria-live="polite" className="mt-1 text-[17px] leading-tight text-ink-700">
      <span className="mr-1 inline-block font-display font-semibold text-[34px] @4xl:text-[44px] leading-tight text-ink-900 tabular-nums">
        {format(t.puzzle.trainer.block, { current, target })}
      </span>{' '}
      <span className="inline-block @4xl:block">{t.puzzle.trainer.blockOf}</span>
    </p>
  )
}

// The student's puzzle rating, large, once there are answers enough behind it; after an answer the change shows beside it in brass (gain)
// or in the margin's ink (loss).
function RatingLine({ rating, rated, outcome }: { rating: number; rated: number; outcome: PuzzleAttemptOutcome | null }) {
  const { t, locale } = useI18n()
  if (!puzzleRatingShown(rated)) {
    return <p className="mt-1 text-[17px] text-ink-700">{format(t.puzzle.ratingUntil, { count: rated, total: PUZZLE_RATING_SHOWN_FROM })}</p>
  }
  // The answer that brings the number to the screen has no "before" to compare with.
  const delta = outcome && outcome.rated && rated > PUZZLE_RATING_SHOWN_FROM ? outcome.ratingAfter - outcome.ratingBefore : 0
  return (
    <p className="mt-1 font-display font-semibold text-[34px] @4xl:text-[44px] leading-tight text-ink-900 tabular-nums">
      {format(t.puzzle.trainer.ratingNow, { rating: formatNumber(locale, rating) })}
      {delta !== 0 && (
        <span
          key={`${outcome?.ratingAfter}`}
          className={cn('habit-pop ml-3 inline-block text-[24px] @4xl:text-[28px]', delta > 0 ? 'text-brass-ink' : 'text-margin-ink')}
        >
          {delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`}
        </span>
      )}
    </p>
  )
}

function Status({ phase, outcome, card, rated, showRating }: { phase: Phase; outcome: PuzzleAttemptOutcome | null; card: PuzzleCard; rated: number; showRating: boolean }) {
  const { t, locale } = useI18n()
  const p = t.puzzle.trainer
  const status = useGameStore((s) => s.status)
  const mistakes = useGameStore((s) => s.mistakes)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const pieceHints = useGameStore((s) => s.pieceHints)
  const revealedMoves = useGameStore((s) => s.revealedMoves)

  let lines: { text: string; tone?: 'good' | 'bad'; unseen?: boolean }[]
  if (phase === 'done' && outcome) {
    lines = [{ text: p.result[outcome.result], tone: outcome.result === 'failed' ? 'bad' : 'good' }]
    // The large number above shows the change; here it is said for whoever does not see it.
    if (showRating && !outcome.rated) lines.push({ text: p.unrated })
    else if (showRating && rated > PUZZLE_RATING_SHOWN_FROM) {
      lines.push({ text: format(p.ratingChange, { from: formatNumber(locale, outcome.ratingBefore), to: formatNumber(locale, outcome.ratingAfter) }), unseen: true })
    }
  } else if (phase === 'unsaved') {
    lines = [{ text: p.result[puzzleResult({ mistakes, pieceHints, revealedMoves })] }, { text: p.saveFailed }]
  } else if (phase === 'saving') {
    lines = [{ text: p.result[puzzleResult({ mistakes, pieceHints, revealedMoves })], tone: mistakes > 0 ? 'bad' : 'good' }, { text: p.saving }]
  } else if (status === 'waiting' || (status === 'thinking' && currentNodeId === null)) {
    lines = [{ text: p.watchOpponent }]
  } else if (status === 'error') {
    lines = [{ text: p.wrong, tone: 'bad' }]
  } else {
    const first = currentNodeId === 'm0'
    lines = [{ text: first ? `${p.findBest} ${p.playAs[card.playerColor]}` : mistakes > 0 ? p.wrong : p.keepGoing, tone: mistakes > 0 && !first ? 'bad' : undefined }]
  }

  return (
    <div aria-live="polite" className="mt-4 min-h-[4.5rem]">
      {lines.map((line, i) => (
        <p
          key={`${i}-${line.text}`}
          className={cn(
            i === 0 ? 'font-display text-[22px] @4xl:text-[24px] leading-snug' : 'mt-1 text-[17px] leading-relaxed',
            line.unseen && 'sr-only',
            line.tone === 'good' && 'text-accent',
            line.tone === 'bad' && 'text-margin-ink',
            !line.tone && 'text-ink-900',
          )}
        >
          {line.text}
        </p>
      ))}
    </div>
  )
}

export function HintButton({ disabled }: { disabled: boolean }) {
  const { t } = useI18n()
  const p = t.puzzle.trainer
  const hintLevel = useGameStore((s) => s.hintLevel)
  const status = useGameStore((s) => s.status)
  const requestHint = useGameStore((s) => s.requestHint)
  const label = hintLevel === 0 ? p.hint : hintLevel === 1 ? p.showMove : p.hintShown
  return (
    <DrillAction className="mt-2 @4xl:mt-4">
      <Button
        variant="secondary"
        size="lg"
        onClick={requestHint}
        disabled={disabled || hintLevel === 2 || (status !== 'idle' && status !== 'error')}
        className="w-full"
      >
        <Lightbulb className="w-4 h-4 text-reward-strong" aria-hidden />
        {label}
      </Button>
    </DrillAction>
  )
}
