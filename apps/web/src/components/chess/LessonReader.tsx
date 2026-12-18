'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import Link from 'next/link'
import type { TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { ChevronLeft, ChevronRight, Eye, Lightbulb, RefreshCcw } from 'lucide-react'
import { useGameStore, type GameStatus } from '@/store/GameStore'
import { Button, buttonClasses } from '@/components/ui'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { ChessWrapper } from '@/lib/chess'
import { moveLabel, type CoachLine } from '@/lib/coach-message'
import { isTypingTarget, linePosition, lineMoves, mainLine } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { coachWords, practiceFeedback } from '@/lib/practice-feedback'
import { reviewedTodayCookie } from '@/lib/review-session'
import {
  browserLocalStorage,
  decideQuickReview,
  quickReviewDecisionFor,
  quickReviewSnapshot,
  quickReviewStart,
  subscribeQuickReview,
} from '@/lib/quick-review'
import { reviewMinutes } from '@/lib/today-plan'
import type { DueReview } from '@/lib/api-client'
import { runCost } from '@/lib/celebration'
import DiagramCaption from './DiagramCaption'
import { PlayFromHere, nextReviewText, resultTitle, useNarration } from './CoachConsole'
import { retryRecording } from './ProgressTracker'
import { useCourseLanguage } from './CourseLanguage'
import { GlossaryText } from './GlossaryText'
import { KeyboardMove } from './KeyboardMove'
import { NotationToggle } from './NotationToggle'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { CelebrationDetails, CelebrationSummary, ComboChip, EarnedXp } from '@/components/habit/PracticeCelebration'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'

// The lesson's page in the notebook: the move on the board written large, its comment set like
// a book's text, the line with the current move highlighted and the one thing to do next. On a
// phone the actions sit at the end of the page and stick to the bottom of the screen while the
// page is in view, so the thumb always finds them and they never cover the page's last lines.
// Only presentation: the session's state machine and scoring live in the store and the domain.

// Below the two-column layout the actions become the sticky footer, kept short (one button row)
// so the board, the move and its comment fit above it.
const ACTION_BAR =
  'order-last sticky bottom-0 z-10 -mx-5 sm:-mx-8 px-5 sm:px-8 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-paper/95 backdrop-blur-sm border-t border-paper-edge ' +
  '@4xl:order-none @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pt-0 @4xl:pb-0 @4xl:bg-transparent @4xl:backdrop-blur-none @4xl:border-0'

// A review of the day's session: the run is counted in today's tally when it ends, and the end
// screen says how many are left (`left`, see review-session).
export interface ReviewRun {
  userId: string
  exerciseId: string
  left: number
}

// The cards due today that a lesson's end may offer before the next lesson. Whether the interlude
// shows is the domain's rule (QuickReview), decided once the run is saved.
export interface QuickReviewInvite {
  userId: string
  dueToday: number
  first: DueReview
  // Where the interlude returns: the lesson's own way on.
  back: string
}

interface LessonReaderProps {
  // The page's heading (course, lesson), drawn by the server.
  heading: ReactNode
  // What goes in the margin under the text: the lesson's cards.
  margin?: ReactNode
  nextLessonUrl: string
  nextLabel: string
  reviewable: boolean
  review?: ReviewRun
  // Under the result on the end screen (the guest's invitation to keep the progress).
  closingNote?: ReactNode
  trail?: TrailProgress | null
  quickReview?: QuickReviewInvite
  onStartPractice?: () => void
  onRewatch?: () => void
  // The end screen's way back to the day's page; off for the landing's visitor, who has none.
  backToToday?: boolean
  // On a phone, the page stops at the comment: no lesson name and notation row (the landing has
  // its own title), no line and no "play from here", so the actions come right after the comment.
  compactPhone?: boolean
}

export default function LessonReader({ heading, margin, nextLessonUrl, nextLabel, reviewable, review, closingNote, trail, quickReview, onStartPractice, onRewatch, backToToday = true, compactPhone = false }: LessonReaderProps) {
  const { comment, status, mode, exerciseMoves, currentNodeId, initialFen, playNextMove, playPreviousMove, restartExercise } = useGameStore()
  const { t } = useI18n()
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const position = linePosition(line, currentNodeId)

  useOpponentReveal()
  usePracticeSounds()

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

  const watching = mode === 'watch'

  const headingRow = (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">{heading}</div>
      <NotationToggle className="shrink-0" />
    </div>
  )
  // On a phone the page opens on the move and its comment, right under the board; the lesson's
  // name and the notation switch come after them. From the two-column layout the name heads the
  // page with the whole width, and the switch sits on the stage's line, beside the move count.
  const top = <div className="hidden @4xl:block @4xl:shrink-0">{heading}</div>
  const bottom = <div className="mt-6 border-t border-paper-edge pt-4 @4xl:hidden">{headingRow}</div>
  const moveOf = position.total > 0 ? format(t.lesson.reader.moveOf, { current: position.current, total: position.total }) : null

  // A new move starts its comment from the top of the page's scrolling text.
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollRef.current?.scrollTo?.({ top: 0 })
  }, [currentNodeId, mode])

  if (mode === 'practice' && status === 'completed') {
    return (
      <div className="flex flex-col @4xl:flex-1 @4xl:min-h-0">
        {top}
        <ChapterClosing
          comment={comment}
          reviewable={reviewable}
          review={review}
          nextLessonUrl={nextLessonUrl}
          nextLabel={nextLabel}
          note={closingNote}
          trail={trail}
          quickReview={quickReview}
          onRestart={restartExercise}
          onRewatch={onRewatch}
          backToToday={backToToday}
        />
      </div>
    )
  }

  const stage = watching ? t.chess.coach.watchTitle : t.chess.coach.practiceTitle
  const current = line.find((m) => m.id === currentNodeId)
  const skip = watching && onStartPractice && status !== 'completed' && (
    <button
      type="button"
      onClick={onStartPractice}
      className="self-start rounded-[6px] text-caption font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {t.chess.coach.skipToPractice}
    </button>
  )

  // Beside the board the page is three parts, as on Lichess and Chessable: the header, the text
  // (the only part that scrolls when a comment is long) and the actions, always in view at the
  // foot. On a phone the two wrappers below are `contents`: the page flows under the board as
  // before, with the actions stuck to the bottom of the screen.
  return (
    <div className="flex flex-col @4xl:flex-1 @4xl:min-h-0">
      {top}

      <div className="@4xl:mt-3 @4xl:shrink-0 @4xl:border-t @4xl:border-paper-edge @4xl:pt-3 @4xl:flex @4xl:flex-wrap @4xl:items-center @4xl:justify-between @4xl:gap-x-3 @4xl:gap-y-1">
        <p className="text-caption font-semibold text-ink-600">
          {stage}
          {moveOf && <span className="font-normal text-ink-500 tabular-nums"> · {moveOf}</span>}
          {!watching && <RunCounters />}
          {!watching && <ComboChip className="ml-2 align-middle" />}
          <SoundToggle className="ml-1 -my-1 align-middle" />
        </p>
        <span className="hidden @4xl:block"><NotationToggle /></span>
      </div>

      <div
        ref={scrollRef}
        data-lesson-text
        className="contents @4xl:flex @4xl:flex-col @4xl:flex-1 @4xl:min-h-0 @4xl:overflow-y-auto @4xl:overscroll-contain @4xl:-mx-6 @4xl:px-6 @4xl:pb-3"
      >
        <CurrentMove
          move={current ?? null}
          startLabel={initialFen === ChessWrapper.STARTING_FEN ? t.lesson.reader.start : t.lesson.reader.startCard}
        />
        {/* Beside the page the diagram's caption lives here, under the move, not under the board. */}
        <DiagramCaption variant="panel" />

        <Words comment={comment} watching={watching} />

        {skip && <div className="mt-3 flex @4xl:hidden">{skip}</div>}
        {!watching && <KeyboardMove />}

        {!compactPhone && bottom}

        {compactPhone ? (
          <div className="hidden @4xl:contents">
            <LineText />
          </div>
        ) : (
          <LineText />
        )}

        {/* Not during practice: a free game from the current position would reveal the line. */}
        {watching &&
          (compactPhone ? (
            <div className="hidden @4xl:contents">
              <PlayFromHere className="mt-5 self-start" />
            </div>
          ) : (
            <PlayFromHere className="mt-5 self-start" />
          ))}

        {margin}

        {/* Keeps the comment readable above the sticky footer on a phone. */}
        <span aria-hidden className="h-2 @4xl:hidden" />
      </div>

      <div className="contents @4xl:block @4xl:shrink-0 @4xl:border-t @4xl:border-paper-edge @4xl:pt-3">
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
        {watching && (
          <div className="mt-2 hidden flex-wrap items-center justify-between gap-x-4 gap-y-1 @4xl:flex">
            {skip || <span />}
            <KeyHint />
          </div>
        )}
      </div>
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
    <p className={cn('mt-0.5 @4xl:mt-3 font-display font-semibold leading-tight', move ? 'moves text-[26px] text-ink-900' : 'text-[22px] text-ink-700')}>
      {text}
    </p>
  )
}

// The verdict on the last practice move (green ink, or the move struck through in the margin's
// ink) and the coach's words, set as a book's text: first what the coach said about the student's
// move, then the opponent's reply (the next instruction). One live region, read once per change.
function Words({ comment, watching }: { comment: CoachLine; watching: boolean }) {
  const { t } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const moveComments = useGameStore((s) => s.moveComments)
  const feedback = useGameStore((s) =>
    practiceFeedback({ status: s.status, mode: s.mode, guided: s.guided, pausedReplies: s.pausedReplies, hintLevel: s.hintLevel, currentNodeId: s.currentNodeId, moves: s.exerciseMoves }),
  )
  const guided = useGameStore((s) => s.guided)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const verdict = watching && !guided ? null : feedback
  // A move off the line is named and struck through; the coach's sentence would repeat it.
  const offLine = verdict === 'wrong' && comment.kind === 'move' && comment.key === 'notTheory' ? comment : null
  const struck = offLine ? formatMoves(moveLabel(offLine.san, offLine.fenAfter, courseLanguage), style, courseLanguage) : null

  const lines = coachWords({ comment, moveComments: verdict ? moveComments : [] })

  const ref = useRef<HTMLDivElement>(null)
  useKeepInView(ref, `${JSON.stringify(lines)}|${verdict ?? ''}`)

  return (
    <div ref={ref} aria-live="polite" className="mt-2">
      {verdict === 'correct' && (
        // A new key per right move replays the pop and the warm flash behind the tick.
        <p key={currentNodeId ?? 'start'} className="nb-ink text-[18px] text-accent!">
          <span className="habit-pop habit-glow inline-block rounded-[6px] px-1.5 -mx-1.5">
            <span aria-hidden>✓ </span>
            {t.chess.coach.correct}
          </span>
        </p>
      )}
      {verdict === 'wrong' && (
        <p className="nb-ink text-[18px] text-margin-ink!">
          {struck && (
            <>
              <s className="decoration-2">{struck}</s>
              {' · '}
            </>
          )}
          {t.chess.coach.wrong}
        </p>
      )}
      {offLine ? (
        <p className={WORDS_TEXT}>
          <GlossaryText text={t.lesson.reader.tryAgain} language={courseLanguage} />
        </p>
      ) : (
        lines.map((line, index) => <SaidLine key={index} line={line} className={cn(WORDS_TEXT, index > 0 && 'mt-2')} />)
      )}
    </div>
  )
}

const WORDS_TEXT = 'mt-1 max-w-[60ch] font-display text-[17px] leading-[1.55] @4xl:text-[18px] @4xl:leading-[1.5] text-ink-900'

// One thing the coach says, in the language and notation the student reads.
function SaidLine({ line, className }: { line: CoachLine; className: string }) {
  const said = useNarration(line)
  return (
    <p className={className}>
      <GlossaryText text={said.text} language={said.language} />
    </p>
  )
}

// On a phone the board sticks under the top bar. When a new comment or verdict lands while the
// page is scrolled down, its top could sit under the board: scroll just enough to show it.
function useKeepInView(ref: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const element = ref.current
    const board = document.querySelector<HTMLElement>('[data-lesson-board]')
    if (!element || !board || getComputedStyle(board).position !== 'sticky') return
    const hidden = board.getBoundingClientRect().bottom - element.getBoundingClientRect().top
    if (hidden > 0) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollBy({ top: -hidden - 8, behavior: smooth ? 'smooth' : 'auto' })
    }
  }, [ref, key])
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
    <section aria-label={t.lesson.reader.line} className="mt-6 @4xl:mt-5 border-t border-paper-edge pt-4 @4xl:pt-3">
      <h2 className="text-caption font-semibold uppercase tracking-[0.08em]">
        <span className="text-ink-500">{t.lesson.reader.line}</span>
      </h2>
      <p className="moves mt-2 text-body leading-[1.9] @4xl:leading-[1.7]">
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
    <p className="flex items-center gap-1.5 text-caption text-ink-500 [@media(pointer:coarse)]:hidden!">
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
      <div data-lesson-actions className={cn(ACTION_BAR, 'mt-6 @4xl:mt-0 flex gap-2')}>
        {/* On a phone only the icon, so the main action keeps a single line. */}
        <Button variant="secondary" size="lg" onClick={onReplay} className="px-4" title={t.chess.coach.replay}>
          <RefreshCcw className="w-4 h-4" aria-hidden />
          <span className="max-sm:sr-only">{t.chess.coach.replay}</span>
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
    <div data-lesson-actions className={cn(ACTION_BAR, 'mt-6 @4xl:mt-0 flex items-center gap-2')}>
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
      <div data-lesson-actions className={cn(ACTION_BAR, 'mt-6 @4xl:mt-0')}>
        <Button size="lg" onClick={onContinue} className="w-full">
          {t.chess.coach.continue}
        </Button>
      </div>
    )
  }

  const label = hintLevel === 0 ? t.chess.coach.hintPiece : hintLevel === 1 ? t.chess.coach.hintMove : t.chess.coach.hintShown
  return (
    <div data-lesson-actions className={cn(ACTION_BAR, 'mt-6 @4xl:mt-0')}>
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

// The end of a practice run, on one screen without scrolling (as Duolingo, Lichess and Brilliant
// do): the verdict with the XP beside it, one line of progress, a milestone only if this run
// unlocked it, and the way on. The breakdown, the rule, the level, the streak and the coach's
// last words wait folded under "see details", after the buttons.
function ChapterClosing({
  comment,
  reviewable,
  review,
  nextLessonUrl,
  nextLabel,
  note,
  trail,
  quickReview,
  onRestart,
  onRewatch,
  backToToday,
}: {
  comment: CoachLine
  reviewable: boolean
  review?: ReviewRun
  nextLessonUrl: string
  nextLabel: string
  note?: ReactNode
  trail?: TrailProgress | null
  quickReview?: QuickReviewInvite
  onRestart: () => void
  onRewatch?: () => void
  backToToday: boolean
}) {
  // A step of the beginner trail: once the run is saved the trail is read again, and the way on
  // is its next step (the lesson after this one, a puzzle block, a game), not the trail page.
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  const completion = useGameStore((s) => s.completion)
  const completionStatus = useGameStore((s) => s.completionStatus)
  const mistakes = useGameStore((s) => s.mistakes)
  const hints = useGameStore((s) => s.pieceHints + s.revealedMoves)
  const { t, locale } = useI18n()
  const m = t.chess.result
  const moveComments = useGameStore((s) => s.moveComments)
  // The practice's closing words (the last move's comment, e.g. "é afogamento"), never the generic end line.
  const lastWords = coachWords({ comment, moveComments }).filter((line) => !(line.kind === 'copy' && line.key === 'lessonCompleted'))
  // The day's session ends with this review: no next one, back to the dashboard.
  const sessionDone = review !== undefined && review.left === 0
  const nextReview = completion?.nextReview ? nextReviewText(m, locale, completion.nextReview) : null
  const cost = runCost(m, locale, mistakes, hints)

  // Playing from the keyboard, the field the student typed in is gone: take focus to the verdict,
  // so the screen reader reads it and Tab goes on from here instead of from the top of the page.
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body || document.activeElement === null) headingRef.current?.focus({ preventScroll: true })
  }, [])

  const savedRun = completion !== null
  useEffect(() => {
    if (onTrail && savedRun) void readTrail()
  }, [onTrail, savedRun, readTrail])

  // A saved review counts in today's tally (a cookie that dies at midnight, see review-session).
  const saved = completion !== null
  useEffect(() => {
    if (!review || !saved) return
    document.cookie = reviewedTodayCookie(document.cookie, review.userId, review.exerciseId, new Date())
  }, [review, saved])

  // The quick review, decided once per saved run: the effect writes the decision (in this
  // browser's storage) and the page reads it back as a snapshot, so rendering stays pure. Skipping
  // it only brings the way on back; the cooldown already started.
  const attemptId = useGameStore((s) => s.attemptId)
  const lessonId = useGameStore((s) => s.exerciseId)
  const quickUser = quickReview?.userId ?? null
  const stored = useSyncExternalStore(
    subscribeQuickReview,
    () => (quickUser ? quickReviewSnapshot(browserLocalStorage(), quickUser) : null),
    () => null,
  )
  useEffect(() => {
    if (!quickReview || !saved || !attemptId || !lessonId) return
    decideQuickReview(browserLocalStorage(), quickReview.userId, { runId: attemptId, lessonId }, quickReview.dueToday)
  }, [quickReview, saved, attemptId, lessonId])
  const offer = quickReview ? quickReviewDecisionFor(stored, attemptId) : null
  const [skipped, setSkipped] = useState(false)
  const interlude = quickReview && offer?.show && !skipped ? { ...quickReview, size: offer.size } : null

  // Beside the board the card is two parts, as the practice page: what the run earned and said
  // (the only part that scrolls when it is long) and, at the foot, the next lesson, always in view.
  // On a phone the page scrolls as a whole and the details go back under the button.
  return (
    <section
      className="rise-in flex flex-col @4xl:flex-1 @4xl:min-h-0 @4xl:mt-6 @4xl:border-t @4xl:border-paper-edge @4xl:pt-5"
      aria-labelledby="chapter-closing"
    >
      <div data-closing-body className="contents @4xl:block @4xl:flex-1 @4xl:min-h-0 @4xl:overflow-y-auto @4xl:overscroll-contain">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="chapter-closing" ref={headingRef} tabIndex={-1} className="outline-none! font-display font-semibold text-[32px] @4xl:text-[36px] leading-tight text-ink-900">
            {resultTitle(m, completion, reviewable)}
          </h2>
          {completion ? (
            <EarnedXp xp={completion.celebration?.xpBreakdown.total ?? completion.xpEarned} />
          ) : (
            completionStatus !== 'failed' && (
              <span className="h-[36px] w-[110px] rounded-[6px] bg-paper-edge/60 animate-pulse" aria-live="polite" aria-busy>
                <span className="sr-only">{m.computing}</span>
              </span>
            )
          )}
        </div>
        {/* A clean run says so in its title; only the cost of a bumpy one needs words. */}
        {cost && <p className="mt-1 text-caption text-ink-600">{cost}</p>}

        <PhaseClosedNote read={trailRead} />

        {sessionDone && <p className="mt-3 font-display font-semibold text-[19px] leading-snug text-ink-900">{t.lesson.reader.reviewsDone}</p>}

        {completion?.celebration && <CelebrationSummary celebration={completion.celebration} />}

        {!completion && completionStatus === 'failed' && (
          <div className="mt-4 max-w-[60ch] border-l-2 border-reward-strong pl-4" role="alert">
            <p className="font-display font-semibold text-[20px] leading-snug text-ink-900">{m.notSaved}</p>
            <p className="mt-1 text-caption leading-relaxed text-ink-600">{m.notSavedHint}</p>
            <Button variant="secondary" className="mt-3" onClick={retryRecording}>
              <RefreshCcw className="w-4 h-4" aria-hidden />
              {m.saveAgain}
            </Button>
          </div>
        )}

        {lastWords.length > 0 && <ClosingWords lines={lastWords} />}

        {note}

        {completion && (
          <details className="group order-last @4xl:order-none mt-4 border-t border-paper-edge pt-3 text-caption leading-relaxed text-ink-600">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-ink-700 hover:text-ink-900 [&::-webkit-details-marker]:hidden">
              <ChevronRight className="w-4 h-4 transition-transform group-open:rotate-90" aria-hidden />
              {t.habit.result.details}
            </summary>
            <div className="mt-3 flex flex-col gap-3">
              {completion?.celebration ? (
                <CelebrationDetails celebration={completion.celebration} nextReview={nextReview} />
              ) : (
                nextReview && (
                  <p>
                    {m.nextReview}: <span className="font-semibold text-ink-900">{nextReview}</span>
                  </p>
                )
              )}
              <PlayFromHere className="self-start" />
            </div>
          </details>
        )}
      </div>

      {/* The foot never scrolls: the next lesson stays in view however long the card above it is. */}
      <div data-closing-actions className="mt-5 @4xl:shrink-0">
        {interlude ? (
          <QuickReviewInterlude invite={interlude} onSkip={() => setSkipped(true)} />
        ) : onTrail && trailEndAction(completionStatus === 'failed' ? 'failed' : completion ? 'saved' : 'saving') === 'next' ? (
          <TrailNextButton read={trailRead} className="w-full" />
        ) : onTrail ? (
          <Link href={TRAIL_PATH} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
            {t.trail.seeTrail}
            <ChevronRight className="w-5 h-5" aria-hidden />
          </Link>
        ) : (
          <Link href={nextLessonUrl} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
            {nextLabel}
            <ChevronRight className="w-5 h-5" aria-hidden />
          </Link>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption font-semibold">
          {onTrail && completionStatus !== 'failed' && <SeeTrailLink />}
          {!sessionDone && !onTrail && backToToday && (
            <Link href="/painel" className="py-1 text-accent underline-offset-4 hover:underline">
              {t.lesson.reader.backToToday}
            </Link>
          )}
          <button type="button" onClick={onRestart} className="inline-flex items-center gap-1.5 py-1 text-ink-600 hover:text-ink-900">
            <RefreshCcw className="w-4 h-4 max-sm:hidden" aria-hidden />
            {m.restart}
          </button>
          {onRewatch && (
            <button type="button" onClick={onRewatch} className="inline-flex items-center gap-1.5 py-1 text-ink-600 hover:text-ink-900">
              <Eye className="w-4 h-4 max-sm:hidden" aria-hidden />
              {m.rewatch}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

// "Quick review": the cards due today, offered between two lessons as Duolingo does in its path.
// It takes the place of the next lesson's button until it is played or skipped, never more.
export function QuickReviewInterlude({ invite, onSkip }: { invite: QuickReviewInvite & { size: number }; onSkip: () => void }) {
  const { t, locale } = useI18n()
  const q = t.lesson.reader.quick
  const id = useId()
  return (
    <section aria-labelledby={id} data-quick-review className="rise-in rounded-[6px] border border-brass/50 bg-paper-edge/30 px-4 pt-3 pb-4">
      <p className="nb-label text-[16px]">{q.label}</p>
      <h3 id={id} className="font-display font-semibold text-[22px] leading-snug text-ink-900">
        {plural(locale, invite.size, q.title)}
      </h3>
      <p className="mt-0.5 text-caption text-ink-600">{format(q.detail, { minutes: reviewMinutes(invite.size) })}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link href={quickReviewStart(invite.first, invite.size, invite.back)} className={buttonClasses({ size: 'lg', className: 'flex-1' })}>
          {q.play}
          <ChevronRight className="w-5 h-5" aria-hidden />
        </Link>
        <Button variant="secondary" size="lg" onClick={onSkip}>
          {q.skip}
        </Button>
      </div>
    </section>
  )
}

// The practice's closing words, four lines at most, so a long comment never pushes the next
// lesson off the screen; "ver mais" opens the rest in place.
function ClosingWords({ lines }: { lines: CoachLine[] }) {
  const m = useI18n().t.chess.result
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [clamped, setClamped] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element || open || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setClamped(element.scrollHeight > element.clientHeight + 1))
    observer.observe(element)
    return () => observer.disconnect()
  }, [open])

  return (
    <div className="mt-4">
      <div ref={ref} id={id} data-closing-words className={cn(!open && 'line-clamp-4')}>
        {lines.map((line, index) => (
          <SaidLine key={index} line={line} className={cn('max-w-[60ch] font-display text-[18px] leading-[1.5] text-ink-800', index > 0 && 'mt-2')} />
        ))}
      </div>
      {(clamped || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
          className="mt-1 rounded-[6px] py-1 text-caption font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {open ? m.readLess : m.readMore}
        </button>
      )}
    </div>
  )
}
