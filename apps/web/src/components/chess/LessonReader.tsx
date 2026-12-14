'use client'

import { useEffect, useMemo, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Eye, Lightbulb, RefreshCcw } from 'lucide-react'
import { useGameStore, type GameStatus } from '@/store/GameStore'
import { Button, buttonClasses } from '@/components/ui'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { ChessWrapper } from '@/lib/chess'
import { moveLabel, type CoachLine } from '@/lib/coach-message'
import { isTypingTarget, linePosition, lineMoves, mainLine } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { practiceFeedback } from '@/lib/practice-feedback'
import { PlayFromHere, nextReviewText, resultTitle, useNarration } from './CoachConsole'
import { retryRecording } from './ProgressTracker'
import { useCourseLanguage } from './CourseLanguage'
import { GlossaryText } from './GlossaryText'
import { NotationToggle } from './NotationToggle'

// The lesson's page in the notebook: the move on the board written large, its comment set like
// a book's text, the line with the current move highlighted and the one thing to do next. On a
// phone the actions sit at the end of the page and stick to the bottom of the screen while the
// page is in view, so the thumb always finds them and they never cover the page's last lines.
// Only presentation: the session's state machine and scoring live in the store and the domain.

// Below the two-column layout the actions become the sticky footer.
const ACTION_BAR =
  'order-last sticky bottom-0 z-10 -mx-5 sm:-mx-8 px-5 sm:px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-paper/95 backdrop-blur-sm border-t border-paper-edge ' +
  '@4xl:order-none @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pt-0 @4xl:pb-0 @4xl:bg-transparent @4xl:backdrop-blur-none @4xl:border-0'

interface LessonReaderProps {
  // The page's heading (course, lesson), drawn by the server.
  heading: ReactNode
  // What goes in the margin under the text: the lesson's cards.
  margin?: ReactNode
  nextLessonUrl: string
  nextLabel: string
  reviewable: boolean
  onStartPractice?: () => void
  onRewatch?: () => void
}

export default function LessonReader({ heading, margin, nextLessonUrl, nextLabel, reviewable, onStartPractice, onRewatch }: LessonReaderProps) {
  const { comment, status, mode, exerciseMoves, currentNodeId, initialFen, playNextMove, playPreviousMove, restartExercise } = useGameStore()
  const { t } = useI18n()
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const position = linePosition(line, currentNodeId)

  useOpponentReveal()

  // ← → turn the page, but never while typing, with a modifier (browser shortcuts) or when
  // something else already handled the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      if (isTypingTarget(event.target as HTMLElement | null)) return
      if (event.key === 'ArrowRight') playNextMove()
      else if (event.key === 'ArrowLeft') playPreviousMove()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [playNextMove, playPreviousMove])

  const stepped = Boolean(onStartPractice || onRewatch)
  const watching = mode === 'watch'

  const top = (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">{heading}</div>
      <NotationToggle className="shrink-0" />
    </div>
  )
  const moveOf = position.total > 0 ? format(t.lesson.reader.moveOf, { current: position.current, total: position.total }) : null

  if (mode === 'practice' && status === 'completed') {
    return (
      <div className="flex flex-col">
        {top}
        <ChapterClosing
          comment={comment}
          reviewable={reviewable}
          nextLessonUrl={nextLessonUrl}
          nextLabel={nextLabel}
          onRestart={restartExercise}
          onRewatch={onRewatch}
        />
      </div>
    )
  }

  const stage = watching ? t.chess.coach.watchTitle : t.chess.coach.practiceTitle
  const current = line.find((m) => m.id === currentNodeId)

  return (
    <div className="flex flex-col">
      {top}

      <p className="mt-4 @4xl:mt-6 border-t border-paper-edge pt-3 @4xl:pt-4 text-[13px] font-semibold text-ink-600">
        {stage}
        {stepped && <span className="font-normal text-ink-500"> · {format(t.chess.coach.step, { step: watching ? 1 : 2 })}</span>}
        {moveOf && <span className="font-normal text-ink-500 tabular-nums"> · {moveOf}</span>}
        {!watching && <RunCounters />}
      </p>

      <CurrentMove
        move={current ?? null}
        startLabel={initialFen === ChessWrapper.STARTING_FEN ? t.lesson.reader.start : t.lesson.reader.startCard}
      />

      <Words comment={comment} watching={watching} />

      {watching ? (
        <WatchActions
          status={status}
          canGoBack={Boolean(currentNodeId)}
          onPrevious={playPreviousMove}
          onNext={playNextMove}
          onReplay={restartExercise}
          onStartPractice={onStartPractice}
        />
      ) : (
        <PracticeActions status={status} onContinue={playNextMove} />
      )}

      {watching && onStartPractice && status !== 'completed' && (
        <button
          type="button"
          onClick={onStartPractice}
          className="mt-3 self-start rounded-[6px] text-[14px] font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {t.chess.coach.skipToPractice}
        </button>
      )}
      {!watching && (
        <p className="mt-3 text-[13px] text-ink-500 leading-relaxed">
          {reviewable ? t.chess.coach.costReviewable : t.chess.coach.cost}
        </p>
      )}

      {watching && <KeyHint />}

      <LineText />

      {/* Not during practice: a free game from the current position would reveal the line. */}
      {watching && <PlayFromHere className="mt-5 self-start" />}

      {margin}

      {/* Keeps the comment readable above the sticky footer on a phone. */}
      <span aria-hidden className="h-2 @4xl:hidden" />
    </div>
  )
}

// The move on the board, written large like the bold move before a book's paragraph. Before the
// first move, the name of the position.
function CurrentMove({ move, startLabel }: { move: { san: string; fen: string } | null; startLabel: string }) {
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const text = move ? formatMoves(moveLabel(move.san, move.fen, courseLanguage), style, courseLanguage) : startLabel
  return (
    <p className={cn('mt-2 @4xl:mt-4 font-display font-semibold leading-tight', move ? 'moves text-[32px] @4xl:text-[40px] text-ink-900' : 'text-[24px] @4xl:text-[30px] text-ink-700')}>
      {text}
    </p>
  )
}

// The verdict on the last practice move (green ink, or the move struck through in the margin's
// ink) and the coach's words, set as a book's text. One live region, read once per change.
function Words({ comment, watching }: { comment: CoachLine; watching: boolean }) {
  const { t } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const said = useNarration(comment)
  const feedback = useGameStore((s) =>
    practiceFeedback({ status: s.status, mode: s.mode, hintLevel: s.hintLevel, currentNodeId: s.currentNodeId, moves: s.exerciseMoves }),
  )
  const verdict = watching ? null : feedback
  // A move off the line is named and struck through; the coach's sentence would repeat it.
  const offLine = verdict === 'wrong' && comment.kind === 'move' && comment.key === 'notTheory' ? comment : null
  const struck = offLine ? formatMoves(moveLabel(offLine.san, offLine.fenAfter, courseLanguage), style, courseLanguage) : null

  return (
    <div aria-live="polite" className="mt-3">
      {verdict === 'correct' && (
        <p className="nb-ink text-[20px] text-accent!">
          <span aria-hidden>✓ </span>
          {t.chess.coach.correct}
        </p>
      )}
      {verdict === 'wrong' && (
        <p className="nb-ink text-[20px] text-margin-ink!">
          {struck && (
            <>
              <s className="decoration-2">{struck}</s>
              {' · '}
            </>
          )}
          {t.chess.coach.wrong}
        </p>
      )}
      <p className="mt-2 max-w-[60ch] font-display text-[19px] sm:text-[20px] leading-[1.65] text-ink-900">
        <GlossaryText text={offLine ? t.lesson.reader.tryAgain : said.text} language={offLine ? courseLanguage : said.language} />
      </p>
    </div>
  )
}

// The line as a book prints it, the move on the board under the highlighter. In practice the
// moves still to play stay hidden behind an ellipsis.
function LineText() {
  const { t } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const mode = useGameStore((s) => s.mode)
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const { moves, hidden } = lineMoves(line, currentNodeId, mode, courseLanguage)
  if (moves.length === 0 && hidden === 0) return null

  return (
    <section aria-label={t.lesson.reader.line} className="mt-7 border-t border-paper-edge pt-4">
      <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em]">
        <span className="text-ink-500">{t.lesson.reader.line}</span>
      </h2>
      <p className="moves mt-2 text-[17px] leading-[1.9]">
        {moves.map((move) => (
          <span key={move.id}>
            <span
              aria-current={move.state === 'current' ? 'step' : undefined}
              className={cn(
                move.state === 'current' && 'nb-highlight font-semibold text-ink-900',
                move.state === 'played' && 'text-ink-700',
                move.state === 'upcoming' && 'text-ink-400',
              )}
            >
              {formatMoves(move.label, style, courseLanguage)}
            </span>{' '}
          </span>
        ))}
        {hidden > 0 && (
          <>
            <span aria-hidden className="text-ink-400">…</span>
            <span className="sr-only">{t.lesson.reader.lineHidden}</span>
          </>
        )}
      </p>
    </section>
  )
}

// The keyboard shortcut, said once and quietly; only where there is a keyboard.
function KeyHint() {
  const { t } = useI18n()
  return (
    <p className="mt-4 hidden items-center gap-1.5 text-[12px] text-ink-500 @4xl:flex [@media(pointer:coarse)]:hidden!">
      <kbd className="nb-kbd">←</kbd>
      <kbd className="nb-kbd">→</kbd>
      <span>{t.lesson.reader.shortcuts}</span>
    </p>
  )
}

function WatchActions({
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
      <div className={cn(ACTION_BAR, 'mt-6 flex gap-2')}>
        <Button variant="secondary" size="lg" onClick={onReplay} className="px-4">
          <RefreshCcw className="w-4 h-4" aria-hidden />
          {t.chess.coach.replay}
        </Button>
        {onStartPractice && (
          <Button size="lg" onClick={onStartPractice} className="flex-1">
            {t.chess.coach.yourTurn}
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className={cn(ACTION_BAR, 'mt-6 flex items-center gap-2')}>
      <Button
        variant="secondary"
        size="lg"
        onClick={onPrevious}
        disabled={!canGoBack}
        className="w-12 shrink-0 px-0!"
        title={t.chess.coach.previousMoveTitle}
        aria-label={t.chess.coach.previousMove}
      >
        <ChevronLeft className="w-5 h-5" aria-hidden />
      </Button>
      <Button size="lg" onClick={onNext} className="flex-1" title={t.chess.coach.nextMoveTitle}>
        {t.chess.coach.nextMove}
        <ChevronRight className="w-5 h-5" aria-hidden />
      </Button>
    </div>
  )
}

function PracticeActions({ status, onContinue }: { status: GameStatus; onContinue: () => void }) {
  const hintLevel = useGameStore((s) => s.hintLevel)
  const requestHint = useGameStore((s) => s.requestHint)
  const { t } = useI18n()

  // Only the landing's blunder demo pauses on the opponent's move; lessons reply on their own.
  if (status === 'waiting') {
    return (
      <div className={cn(ACTION_BAR, 'mt-6')}>
        <Button size="lg" onClick={onContinue} className="w-full">
          {t.chess.coach.continue}
        </Button>
      </div>
    )
  }

  const label = hintLevel === 0 ? t.chess.coach.hintPiece : hintLevel === 1 ? t.chess.coach.hintMove : t.chess.coach.hintShown
  return (
    <div className={cn(ACTION_BAR, 'mt-6')}>
      <Button variant="secondary" size="lg" onClick={requestHint} disabled={hintLevel === 2 || status === 'thinking'} className="w-full">
        <Lightbulb className="w-4 h-4 text-reward-strong" aria-hidden />
        {label}
      </Button>
    </div>
  )
}

// "2 erros · 1 dica", in the line's own words; nothing when the run is clean.
function RunCounters() {
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const { t, locale } = useI18n()
  if (mistakes === 0 && hints === 0) return null
  const parts = [
    mistakes > 0 ? plural(locale, mistakes, t.chess.result.mistakes) : null,
    hints > 0 ? plural(locale, hints, t.chess.result.hints) : null,
  ].filter(Boolean)
  return <span className="font-normal text-ink-500"> · {parts.join(' · ')}</span>
}

// The end of a practice run, as the closing page of a chapter: the verdict, what it cost, the
// XP written in pen, when the line comes back, and the way on.
function ChapterClosing({
  comment,
  reviewable,
  nextLessonUrl,
  nextLabel,
  onRestart,
  onRewatch,
}: {
  comment: CoachLine
  reviewable: boolean
  nextLessonUrl: string
  nextLabel: string
  onRestart: () => void
  onRewatch?: () => void
}) {
  const completion = useGameStore((s) => s.completion)
  const completionStatus = useGameStore((s) => s.completionStatus)
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const { t, locale } = useI18n()
  const m = t.chess.result
  const said = useNarration(comment)
  const lastWords = !(comment.kind === 'copy' && comment.key === 'lessonCompleted') && said.text

  return (
    <section className="rise-in mt-6 flex flex-col border-t border-paper-edge pt-5" aria-labelledby="chapter-closing">
      <p className="nb-label">{t.lesson.reader.closing}</p>
      <h2 id="chapter-closing" className="mt-2 font-display font-semibold text-[32px] sm:text-[36px] leading-tight">
        <span className="text-ink-900">{resultTitle(m, completion, reviewable)}</span>
      </h2>
      <p className="mt-1 text-[15px] text-ink-600">
        {mistakes === 0 && hints === 0
          ? m.clean
          : format(m.cost, { mistakes: plural(locale, mistakes, m.mistakes), hints: plural(locale, hints, m.hints) })}
      </p>

      {completion ? (
        <dl className={cn('mt-6 grid gap-x-8 gap-y-4', completion.nextReview ? 'grid-cols-2' : 'grid-cols-1')}>
          <div>
            <dt className="text-[13px] text-ink-500">{m.earned}</dt>
            <dd className="nb-ink text-[36px] leading-tight">+{format(m.xp, { xp: formatNumber(locale, completion.xpEarned) })}</dd>
          </div>
          {completion.nextReview && (
            <div>
              <dt className="text-[13px] text-ink-500">{m.nextReview}</dt>
              <dd className="font-display font-semibold text-[26px] leading-tight text-ink-900">
                {nextReviewText(m, locale, completion.nextReview)}
              </dd>
            </div>
          )}
        </dl>
      ) : completionStatus === 'failed' ? (
        <div className="mt-6 max-w-[60ch] border-l-2 border-reward-strong pl-4" role="alert">
          <p className="font-display font-semibold text-[20px] leading-snug text-ink-900">{m.notSaved}</p>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-600">{m.notSavedHint}</p>
          <Button variant="secondary" className="mt-3" onClick={retryRecording}>
            <RefreshCcw className="w-4 h-4" aria-hidden />
            {m.saveAgain}
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-2 gap-4" aria-live="polite" aria-busy>
          <span className="sr-only">{m.computing}</span>
          <div className="h-[64px] rounded-[6px] bg-paper-edge/60 animate-pulse" />
          <div className="h-[64px] rounded-[6px] bg-paper-edge/60 animate-pulse" />
        </div>
      )}

      {lastWords && (
        <p className="mt-6 max-w-[60ch] font-display text-[18px] leading-[1.65] text-ink-800">
          <GlossaryText text={said.text} language={said.language} />
        </p>
      )}

      <div className={cn(ACTION_BAR, 'mt-7')}>
        <Link href={nextLessonUrl} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
          {nextLabel}
          <ChevronRight className="w-5 h-5" aria-hidden />
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-semibold">
        <Link href="/painel" className="text-accent underline-offset-4 hover:underline">
          {t.lesson.reader.backToToday}
        </Link>
        <button type="button" onClick={onRestart} className="inline-flex items-center gap-1.5 text-ink-600 hover:text-ink-900">
          <RefreshCcw className="w-4 h-4" aria-hidden />
          {m.restart}
        </button>
        {onRewatch && (
          <button type="button" onClick={onRewatch} className="inline-flex items-center gap-1.5 text-ink-600 hover:text-ink-900">
            <Eye className="w-4 h-4" aria-hidden />
            {m.rewatch}
          </button>
        )}
      </div>

      <PlayFromHere className="mt-5 self-start" />
    </section>
  )
}
