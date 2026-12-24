'use client'

import { useGameStore, type ExerciseMove, type GameStatus } from '@/store/GameStore'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Eye,
  Lightbulb,
  RefreshCcw,
  XCircle,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { studyDaysBetween, type ExerciseCompletion, type Language } from '@chess-openings/domain'
import { Button, buttonClasses, Card } from '@/components/ui'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'
import { narrationText, type CoachLine } from '@/lib/coach-message'
import { practiceFeedback, type PracticeFeedback } from '@/lib/practice-feedback'
import { useNotationStyle } from '@/lib/notation-preference'
import { useCourseLanguage } from './CourseLanguage'
import { GlossaryText } from './GlossaryText'
import { NotationToggle } from './NotationToggle'

function computeProgress(moves: ExerciseMove[], currentNodeId: string | null, status: GameStatus): number {
  if (status === 'completed') return 100
  if (moves.length === 0) return 0

  const depthFrom = (nodeId: string | null): number => {
    const children = moves.filter((m) => m.parentId === nodeId)
    return children.length === 0 ? 0 : 1 + Math.max(...children.map((c) => depthFrom(c.id)))
  }
  const totalDepth = depthFrom(null)

  let currentDepth = 0
  let current = moves.find((m) => m.id === currentNodeId)
  while (current) {
    currentDepth++
    current = moves.find((m) => m.id === current?.parentId)
  }

  return totalDepth > 0 ? Math.round((currentDepth / totalDepth) * 100) : 0
}

interface CoachConsoleProps {
  nextLessonUrl?: string
  nextLabel?: string
  // Lesson flow: the demonstration hands over to practice, and a finished practice can go
  // back to the demonstration. Reviews and cards pass neither: showing the line would give
  // the recall away.
  onStartPractice?: () => void
  onRewatch?: () => void
  // Signed-in practice: the run is recorded and the result screen shows what it earned.
  tracksProgress?: boolean
  // False for a tutorial: it pays XP but never comes back as a review, so the copy must not
  // promise one.
  reviewable?: boolean
}

export default function CoachConsole({
  nextLessonUrl = '/openings',
  nextLabel,
  onStartPractice,
  onRewatch,
  tracksProgress = false,
  reviewable = true,
}: CoachConsoleProps) {
  const { comment, status, mode, playNextMove, playPreviousMove, exerciseMoves, currentNodeId, restartExercise } =
    useGameStore()
  const { t, locale } = useI18n()
  const said = useNarration(comment)

  useOpponentReveal()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') playNextMove()
      else if (e.key === 'ArrowLeft') playPreviousMove()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [playNextMove, playPreviousMove])

  if (mode === 'practice' && status === 'completed') {
    return (
      <PracticeResult
        comment={comment}
        tracksProgress={tracksProgress}
        reviewable={reviewable}
        nextLessonUrl={nextLessonUrl}
        nextLabel={nextLabel ?? t.chess.coach.nextLesson}
        onRestart={restartExercise}
        onRewatch={onRewatch}
      />
    )
  }

  const progress = computeProgress(exerciseMoves, currentNodeId, status)
  const watching = mode === 'watch'
  const stepLabel =
    onStartPractice || onRewatch
      ? format(t.chess.coach.step, { step: watching ? 1 : 2 })
      : formatNumber(locale, progress / 100, { style: 'percent' })

  return (
    <Card className="flex flex-col h-full overflow-hidden">
      <div className="px-4 pt-3.5 pb-3 sm:px-5 sm:pt-4 border-b border-border-subtle">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-semibold text-ink-900 text-body">
            {watching ? t.chess.coach.watchTitle : t.chess.coach.practiceTitle}
          </h2>
          <NotationToggle />
        </div>

        <div className="mt-3 flex items-center gap-3">
          <div
            className="h-1.5 flex-1 bg-surface-sunken rounded-full overflow-hidden"
            role="progressbar"
            aria-label={t.chess.coach.progress}
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full bg-accent rounded-full transition-[width] duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          {!watching && <RunCounters />}
          <span className="text-caption font-semibold text-ink-500 tabular-nums whitespace-nowrap">{stepLabel}</span>
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-5 flex flex-col">
        <FeedbackPanel text={said.text} language={said.language} watching={watching} />

        {watching ? (
          <WatchControls
            status={status}
            canGoBack={Boolean(currentNodeId)}
            onPrevious={playPreviousMove}
            onNext={playNextMove}
            onReplay={restartExercise}
            onStartPractice={onStartPractice}
          />
        ) : (
          <PracticeControls status={status} reviewable={reviewable} onContinue={playNextMove} />
        )}

        {/* Not during practice: a free game from the current position would reveal the line. */}
        {watching && tracksProgress && <PlayFromHere className="mt-4 self-center" />}
      </div>
    </Card>
  )
}

// What the coach says, in the interface language for its generic lines and in the course's for
// its comments, with the moves the way the student reads them.
export function useNarration(line: CoachLine): { text: string; language: Language } {
  const { t, locale } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  return narrationText(line, { messages: t.chess.narration, locale, courseLanguage, style })
}

// Only a verdict gets a title: on the student's turn the coach's line already says what to do.
const FEEDBACK_STYLE: Partial<Record<PracticeFeedback, { box: string; title: string; label: 'wrong' | 'correct' }>> = {
  wrong: { box: 'bg-danger-soft border-danger/25', title: 'text-danger-strong', label: 'wrong' },
  correct: { box: 'bg-success-soft border-success/25', title: 'text-success-strong', label: 'correct' },
}

// The coach's words, and in practice the verdict on the last move above them. One box, so on a
// phone the answer to a move sits right under the board instead of in a separate pill.
function FeedbackPanel({ text, language, watching }: { text: string; language: Language; watching: boolean }) {
  const { t } = useI18n()
  const feedback = useGameStore((s) =>
    practiceFeedback({
      status: s.status,
      mode: s.mode,
      guided: s.guided,
      pausedReplies: s.pausedReplies,
      hintLevel: s.hintLevel,
      currentNodeId: s.currentNodeId,
      moves: s.exerciseMoves,
    }),
  )
  const style = feedback && !watching ? FEEDBACK_STYLE[feedback] ?? null : null
  const Icon = feedback === 'wrong' ? XCircle : feedback === 'correct' ? CheckCircle2 : null

  return (
    <div
      aria-live="polite"
      className={cn(
        'flex-1 rounded-[10px] transition-colors duration-200',
        style ? cn('border px-4 py-3.5 sm:px-5 sm:py-4', style.box) : 'py-1',
      )}
    >
      {style && (
        <p className={cn('flex items-center gap-1.5 text-caption font-bold mb-1', style.title)}>
          {Icon && <Icon className="w-4 h-4" aria-hidden />}
          {t.chess.coach[style.label]}
        </p>
      )}
      <p className={cn('text-body leading-relaxed', feedback === 'wrong' ? 'text-danger-strong' : 'text-ink-900')}>
        <GlossaryText text={text} language={language} />
      </p>
    </div>
  )
}

// Opens the current board in a free game against Stockfish, to try the position out.
export function PlayFromHere({ className }: { className?: string }) {
  const fen = useGameStore((s) => s.fen)
  const playerColor = useGameStore((s) => s.playerColor)
  const pathname = usePathname()
  const { t } = useI18n()
  const query = new URLSearchParams({ fen, color: playerColor, from: pathname })

  return (
    <Link
      href={`/play?${query.toString()}`}
      className={cn(
        'inline-flex items-center gap-1.5 text-caption font-semibold text-accent hover:text-accent-hover transition-colors',
        className,
      )}
    >
      <Cpu className="w-4 h-4" />
      {t.chess.coach.playFromHere}
    </Link>
  )
}

function WatchControls({
  status,
  canGoBack,
  onPrevious,
  onNext,
  onReplay,
  onStartPractice,
}: {
  status: GameStatus
  canGoBack: boolean
  onPrevious: () => void
  onNext: () => void
  onReplay: () => void
  onStartPractice?: () => void
}) {
  const { t } = useI18n()
  if (status === 'completed') {
    return (
      <div className="mt-4 flex flex-col-reverse sm:flex-row gap-2">
        <Button variant="secondary" onClick={onReplay}>
          <RefreshCcw className="w-4 h-4" />
          {t.chess.coach.replay}
        </Button>
        {onStartPractice && (
          // In the phone's column a flex-1 basis of 0 squeezed the button to ~21px; it only grows in the row.
          <Button onClick={onStartPractice} className="sm:flex-1">
            {t.chess.coach.yourTurn}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          onClick={onPrevious}
          disabled={!canGoBack}
          size="icon"
          className="shrink-0"
          title={t.chess.coach.previousMoveTitle}
          aria-label={t.chess.coach.previousMove}
        >
          <ChevronLeft className="w-5 h-5" aria-hidden />
        </Button>
        <Button onClick={onNext} className="flex-1" title={t.chess.coach.nextMoveTitle}>
          {t.chess.coach.nextMove}
          <ChevronRight className="w-5 h-5" aria-hidden />
        </Button>
      </div>
      {onStartPractice && (
        <button
          onClick={onStartPractice}
          className="rounded-[6px] px-2 py-1 text-caption font-semibold text-ink-500 hover:text-ink-900 transition-colors self-center"
        >
          {t.chess.coach.skipToPractice}
        </button>
      )}
    </div>
  )
}

function PracticeControls({
  status,
  reviewable,
  onContinue,
}: {
  status: GameStatus
  reviewable: boolean
  onContinue: () => void
}) {
  const hintLevel = useGameStore((s) => s.hintLevel)
  const requestHint = useGameStore((s) => s.requestHint)
  const { t } = useI18n()

  // Only the landing's blunder demo pauses on the opponent's move; lessons reply on their own.
  if (status === 'waiting') {
    return (
      <Button onClick={onContinue} className="mt-4 w-full">
        {t.chess.coach.continue}
      </Button>
    )
  }

  const label = hintLevel === 0 ? t.chess.coach.hintPiece : hintLevel === 1 ? t.chess.coach.hintMove : t.chess.coach.hintShown

  return (
    <div className="mt-4 flex flex-col gap-2">
      <Button
        variant="secondary"
        onClick={requestHint}
        disabled={hintLevel === 2 || status === 'thinking'}
        className="w-full"
      >
        <Lightbulb className="w-4 h-4 text-warning" aria-hidden />
        {label}
      </Button>
      <p className="text-caption text-ink-500 text-center leading-relaxed">
        {reviewable ? t.chess.coach.costReviewable : t.chess.coach.cost}
      </p>
    </div>
  )
}

function RunCounters() {
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const { t, locale } = useI18n()
  if (mistakes === 0 && hints === 0) return null

  return (
    <div className="flex items-center gap-3 text-caption font-semibold text-ink-500">
      {mistakes > 0 && (
        <span className="inline-flex items-center gap-1" title={t.chess.coach.mistakesTitle}>
          <XCircle className="w-3.5 h-3.5 text-danger" aria-hidden />
          {mistakes}
          <span className="sr-only">{plural(locale, mistakes, t.chess.coach.mistakes)}</span>
        </span>
      )}
      {hints > 0 && (
        <span className="inline-flex items-center gap-1" title={t.chess.coach.hintsTitle}>
          <Lightbulb className="w-3.5 h-3.5 text-warning" aria-hidden />
          {hints}
          <span className="sr-only">{plural(locale, hints, t.chess.coach.hints)}</span>
        </span>
      )}
    </div>
  )
}

type ResultMessages = Messages['chess']['result']

export function resultTitle(m: ResultMessages, completion: ExerciseCompletion | null, reviewable: boolean): string {
  const done = reviewable ? m.lineDone : m.lessonDone
  if (!completion) return done
  if (completion.quality === 5) return m.perfect
  if (completion.quality === 4) return m.great
  if (completion.quality === 3) return done
  // A Critical card stays in the lesson, without a date: nothing will bring it back to reinforce.
  return completion.nextReview ? m.reinforce : m.almost
}

// "amanhã", "in 3 days", "hoy": counted in Brasília days, like the review schedule.
export function nextReviewText(m: ResultMessages, locale: Locale, date: string, now: Date = new Date()): string {
  const days = studyDaysBetween(now, new Date(date))
  if (days <= 0) return m.today
  if (days === 1) return m.tomorrow
  return plural(locale, days, m.inDays)
}

function PracticeResult({
  comment,
  tracksProgress,
  reviewable,
  nextLessonUrl,
  nextLabel,
  onRestart,
  onRewatch,
}: {
  comment: CoachLine
  tracksProgress: boolean
  reviewable: boolean
  nextLessonUrl: string
  nextLabel: string
  onRestart: () => void
  onRewatch?: () => void
}) {
  const completion = useGameStore((s) => s.completion)
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const passed = !completion || completion.quality >= 3
  const { t, locale } = useI18n()
  const m = t.chess.result
  const said = useNarration(comment)

  return (
    <Card className="rise-in flex flex-col h-full p-5 sm:p-7">
      <h2 className={cn('font-display font-semibold text-title sm:text-title leading-tight', passed ? 'text-ink-900' : 'text-reward-strong')}>
        {resultTitle(m, completion, reviewable)}
      </h2>
      <p className="text-caption text-ink-500 mt-1">
        {mistakes === 0 && hints === 0
          ? m.clean
          : format(m.cost, { mistakes: plural(locale, mistakes, m.mistakes), hints: plural(locale, hints, m.hints) })}
      </p>

      {tracksProgress && (
        completion ? (
          <dl className={cn('mt-5 grid gap-x-6 border-y border-border-subtle py-3', completion.nextReview ? 'grid-cols-2' : 'grid-cols-1')}>
            <div>
              <dt className="text-caption text-ink-500">{m.earned}</dt>
              <dd className="font-display font-semibold text-title leading-tight text-reward-strong oldstyle-nums">
                {format(m.xp, { xp: formatNumber(locale, completion.xpEarned) })}
              </dd>
            </div>
            {/* A tutorial and a Critical card have no next review. */}
            {completion.nextReview && (
              <div>
                <dt className="text-caption text-ink-500">{m.nextReview}</dt>
                <dd className="font-display font-semibold text-title leading-tight text-ink-900">
                  {nextReviewText(m, locale, completion.nextReview)}
                </dd>
              </div>
            )}
          </dl>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2" aria-live="polite" aria-busy>
            <span className="sr-only">{m.computing}</span>
            <div className="h-[70px] rounded-[10px] bg-surface-sunken animate-pulse" />
            <div className="h-[70px] rounded-[10px] bg-surface-sunken animate-pulse" />
          </div>
        )
      )}

      {/* The last move's explanation matters (on a card it is the answer); the generic line does not. */}
      {!(comment.kind === 'copy' && comment.key === 'lessonCompleted') && said.text && (
        <p className="mt-5 text-ink-700 text-body leading-relaxed">
          <GlossaryText text={said.text} language={said.language} />
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2">
        <Link href={nextLessonUrl} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
          {nextLabel}
        </Link>
        <div className={cn('grid gap-2', onRewatch ? 'grid-cols-2' : 'grid-cols-1')}>
          <Button variant="secondary" onClick={onRestart}>
            <RefreshCcw className="w-4 h-4" aria-hidden />
            {m.restart}
          </Button>
          {onRewatch && (
            <Button variant="secondary" onClick={onRewatch}>
              <Eye className="w-4 h-4" aria-hidden />
              {m.rewatch}
            </Button>
          )}
        </div>
      </div>

      {tracksProgress && <PlayFromHere className="mt-4 self-center" />}
    </Card>
  )
}
