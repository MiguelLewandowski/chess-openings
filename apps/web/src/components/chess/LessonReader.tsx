'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { lessonVerdict, reviewQuality, studentMoveCount, type TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { useShallow } from 'zustand/react/shallow'
import { ChevronRight, RefreshCcw } from 'lucide-react'
import { useGameStore, type GameStatus } from '@/store/GameStore'
import { Button } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { ChessWrapper } from '@/lib/chess'
import { moveLabel, type CoachLine } from '@/lib/coach-message'
import { lineMoves, mainLine } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { coachWords, lastStudentMove, practiceFeedback } from '@/lib/practice-feedback'
import { reviewedTodayCookie } from '@/lib/review-session'
import type { DueReview } from '@/lib/api-client'
import { moveToKeep, type LessonIdeas } from '@/lib/lesson-closing'
import { whenBack } from '@/lib/pawn'
import { LessonEnd, type LessonEndProps } from './LessonEnd'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { retryRecording } from './ProgressTracker'
import { useCourseLanguage } from './CourseLanguage'
import { GlossaryText } from './GlossaryText'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { MemorySheet } from './MemorySheet'
import { KeyboardMove } from './KeyboardMove'
import { NotationToggle } from './NotationToggle'
import { useLineEnded } from '@/hooks/useLineEnded'
import { useNarration } from '@/hooks/useNarration'

// The practice from memory, on the lesson's page: the move on the board, what the coach says of it
// and the hint; at the end of the line, what the run left. The line played along the arrow is
// PlayAlong's. Only presentation: the state machine and the scoring live in the store and the domain.

// A review of the day's session: the run is counted in today's tally when it ends, and the end
// screen says how many are left (`left`, see review-session).
export interface ReviewRun {
  userId: string
  exerciseId: string
  left: number
  // Days since the line was last played, and how many of its paths the student has already seen.
  daysAway: number
  paths: { seen: number; total: number }
}

// The cards due today that a lesson's end may offer before the next lesson. Whether the invitation
// shows is the domain's rule (QuickReview), decided once the run is saved.
export interface QuickReviewInvite {
  userId: string
  dueToday: number
  first: DueReview
  // Where the quick review returns: the lesson's own way on.
  back: string
}

interface LessonReaderProps {
  place: LessonPlace
  // What goes in the margin under the text: the lesson's cards.
  margin?: ReactNode
  nextLessonUrl: string
  nextLabel: string
  reviewable: boolean
  applied?: boolean
  // The lesson's own line: it moves the lesson's pawn. Off for a card and for a tutorial.
  hasPawn?: boolean
  // What the end screen can quote from the theory (see lesson-closing).
  ideas?: LessonIdeas
  review?: ReviewRun
  invites?: LessonEndProps['invites']
  offer?: ReactNode
  // Starts a game of the course's opening; absent for a course that has no opening to play.
  playHref?: string | null
  trail?: TrailProgress | null
  trailStep?: string | null
  quickReview?: QuickReviewInvite
  onRewatch?: () => void
  // The end screen's way back to the day's page (see LessonEnd).
  backToToday?: boolean
}

export default function LessonReader({ place, margin, nextLessonUrl, nextLabel, reviewable, applied, hasPawn = false, ideas, review, invites, offer, playHref, trail, trailStep = null, quickReview, onRewatch, backToToday = true }: LessonReaderProps) {
  const { comment, status, coached, exerciseMoves, currentNodeId, initialFen, playNextMove, restartExercise } = useGameStore()
  const { t } = useI18n()

  if (useLineEnded()) {
    return coached || hasPawn ? (
      <LessonEnd
        place={place}
        margin={margin}
        reviewable={reviewable}
        applied={applied}
        hasPawn={hasPawn}
        ideas={ideas}
        review={review}
        nextUrl={nextLessonUrl}
        nextLabel={nextLabel}
        invites={invites}
        offer={offer}
        playHref={playHref}
        trail={trail}
        trailStep={trailStep}
        quickReview={quickReview}
        onRestart={restartExercise}
        onRewatch={onRewatch}
        backToToday={backToToday}
      />
    ) : (
      <CardClosing
        place={place}
        comment={comment}
        reviewable={reviewable}
        review={review}
        nextLessonUrl={nextLessonUrl}
        nextLabel={nextLabel}
        trail={trail}
        trailStep={trailStep}
        onRestart={restartExercise}
        backToToday={backToToday}
      />
    )
  }

  if (coached) return <MemorySheet place={place} instructed={!reviewable} applied={applied} review={review} />

  return (
    <LessonSheet place={place} page={currentNodeId} foot={<PracticeActions status={status} onContinue={playNextMove} />}>
      <CurrentMove
        move={exerciseMoves.find((m) => m.id === currentNodeId) ?? null}
        startLabel={initialFen === ChessWrapper.STARTING_FEN ? t.lesson.reader.start : t.lesson.reader.startCard}
      />
      <Words comment={comment} />
      <KeyboardMove />
      <details data-lesson-more className="group mt-2">
        <summary className="ls-more cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <ChevronRight className="group-open:rotate-90" aria-hidden />
          {t.lesson.reader.more}
        </summary>
        <div className="ls-fold flex flex-col gap-3">
          <LineText />
          <NotationToggle className="self-start" />
          {margin}
        </div>
      </details>
    </LessonSheet>
  )
}

// The move on the board, written large like the bold move before a book's paragraph. Before the
// first move, the name of the position.
function CurrentMove({ move, startLabel }: { move: { san: string; fen: string } | null; startLabel: string }) {
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const text = move ? formatMoves(moveLabel(move.san, move.fen, courseLanguage), style, courseLanguage) : startLabel
  return (
    <p className={cn('font-semibold leading-tight', move ? 'moves text-[26px] text-ink-900' : 'text-[22px] text-ink-700')}>
      {text}
    </p>
  )
}

// The verdict on the last practice move (green ink, or the move struck through in the margin's
// ink) and the coach's words, set as a book's text: first what the coach said about the student's
// move, then the opponent's reply (the next instruction). One live region, read once per change.
function Words({ comment }: { comment: CoachLine }) {
  const { t } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const moveComments = useGameStore((s) => s.moveComments)
  const feedback = useGameStore((s) =>
    practiceFeedback({ status: s.status, step: s.step, hintLevel: s.hintLevel, currentNodeId: s.currentNodeId, moves: s.exerciseMoves }),
  )
  const answered = useGameStore((s) => lastStudentMove(s.exerciseMoves, s.currentNodeId))
  // On a move as good as the book's, the coach's sentence is the verdict: the tick on screen
  // would be about the move before it.
  const alsoServes = comment.kind === 'move' && comment.key === 'alsoServes'
  const verdict = alsoServes ? null : feedback
  // A move off the line is named and struck through; the coach's sentence would repeat it.
  const offLine = verdict === 'wrong' && comment.kind === 'move' && comment.key === 'notTheory' ? comment : null
  const struck = offLine ? formatMoves(moveLabel(offLine.san, offLine.fenAfter, courseLanguage), style, courseLanguage) : null

  const lines = coachWords({ comment, moveComments: verdict ? moveComments : [] })

  // Said again on every miss, even when the words are the same.
  const mistakes = useGameStore((s) => s.mistakes)

  return (
    <div aria-live="polite" className="mt-2">
      {verdict === 'correct' && (
        // A new key per right move replays the warm flash behind the tick, once: the opponent's
        // reply keeps the key, since the verdict is still about the same move.
        <p key={answered ?? 'start'} className="nb-ink text-[18px] text-accent!">
          <span className="habit-glow inline-block rounded-[6px] px-1.5 -mx-1.5">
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
        lines.map((line, index) => <SaidLine key={`${index}-${mistakes}`} line={line} className={cn(WORDS_TEXT, index > 0 && 'mt-2')} />)
      )}
    </div>
  )
}

const WORDS_TEXT = 'mt-1 max-w-[60ch] text-[18px] leading-[1.45] text-ink-900'

// One thing the coach says, in the language and notation the student reads; the squares it
// cites are shown on the board beside it.
function SaidLine({ line, className }: { line: CoachLine; className: string }) {
  const said = useNarration(line)
  return (
    <p className={className}>
      <GlossaryText text={said.text} language={said.language} onBoard />
    </p>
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
  const step = useGameStore((s) => s.step)
  const line = useMemo(() => mainLine(exerciseMoves), [exerciseMoves])
  const { moves, hidden } = lineMoves(line, currentNodeId, step, courseLanguage)
  if (moves.length === 0 && hidden === 0) return null

  return (
    <section aria-label={t.lesson.reader.line}>
      <h2 className="text-caption font-semibold uppercase tracking-[0.08em]">
        <span className="text-ink-500">{t.lesson.reader.line}</span>
      </h2>
      <p className="moves mt-1 text-body leading-[1.9] @4xl:leading-[1.7]">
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

function PracticeActions({ status, onContinue }: { status: GameStatus; onContinue: () => void }) {
  const hintLevel = useGameStore((s) => s.hintLevel)
  const requestHint = useGameStore((s) => s.requestHint)
  const { t } = useI18n()

  // Only the landing's blunder demo pauses on the opponent's move; lessons reply on their own.
  if (status === 'waiting') {
    return (
      <button type="button" className="ls-button" data-onward data-go onClick={onContinue}>
        {t.chess.coach.continue}
      </button>
    )
  }

  const label = hintLevel === 0 ? t.chess.coach.hintPiece : hintLevel === 1 ? t.chess.coach.hintMove : t.chess.coach.hintShown
  return (
    <button type="button" className="ls-button" data-hint onClick={requestHint} disabled={hintLevel === 2 || status === 'thinking'}>
      {label}
    </button>
  )
}

// The end of a card: the verdict, the move that was missing or the card's last words, the day it
// comes back and one way on. A lesson ends in LessonEnd.
function CardClosing({
  place,
  comment,
  reviewable,
  review,
  nextLessonUrl,
  nextLabel,
  trail,
  trailStep,
  onRestart,
  backToToday,
}: {
  place: LessonPlace
  comment: CoachLine
  reviewable: boolean
  review?: ReviewRun
  nextLessonUrl: string
  nextLabel: string
  trail?: TrailProgress | null
  trailStep: string | null
  onRestart: () => void
  backToToday: boolean
}) {
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  const completion = useGameStore((s) => s.completion)
  const completionStatus = useGameStore((s) => s.completionStatus)
  const run = useGameStore(useShallow(({ mistakes, pieceHints, revealedMoves, missed, helped, exerciseMoves }) => ({ mistakes, pieceHints, revealedMoves, missed, helped, exerciseMoves })))
  const { t, locale } = useI18n()
  const m = t.chess.result
  const label = useMoveLabel()
  const moveComments = useGameStore((s) => s.moveComments)
  // The practice's closing words (the last move's comment, e.g. "é afogamento"), never the generic end line.
  const lastWords = coachWords({ comment, moveComments }).filter((line) => !(line.kind === 'copy' && line.key === 'lessonCompleted'))
  // Known before the server answers, by the rule it will use, so the title never changes under the
  // reader's eyes.
  const quality = completion?.quality ?? reviewQuality(run, reviewable ? studentMoveCount(run.exerciseMoves) : undefined)
  const verdict = lessonVerdict({ quality, revealedMoves: run.revealedMoves }, { isTutorial: !reviewable })
  const toKeep = verdict === 'almost' ? moveToKeep(run.exerciseMoves, run) : null

  // Playing from the keyboard, the field the student typed in is gone: take focus to the verdict.
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body || document.activeElement === null) headingRef.current?.focus({ preventScroll: true })
  }, [])

  const saved = completion !== null
  useEffect(() => {
    if (onTrail && saved) void readTrail()
  }, [onTrail, saved, readTrail])

  // A saved review counts in today's tally (a cookie that dies at midnight, see review-session).
  useEffect(() => {
    if (!review || !saved) return
    document.cookie = reviewedTodayCookie(document.cookie, review.userId, review.exerciseId, new Date())
  }, [review, saved])

  return (
    <LessonSheet
      place={place}
      page="closing"
      foot={
        <div data-closing-actions className="contents">
          {onTrail && trailEndAction(completionStatus === 'failed' ? 'failed' : completion ? 'saved' : 'saving') === 'next' ? (
            <TrailNextButton read={trailRead} from={trailStep} className="ls-button h-auto! min-h-12 whitespace-normal!" />
          ) : (
            <Link href={onTrail ? TRAIL_PATH : nextLessonUrl} className="ls-button" data-go data-onward>
              {onTrail ? t.trail.seeTrail : nextLabel}
              <ChevronRight aria-hidden />
            </Link>
          )}
          <div className="ls-second">
            <button type="button" onClick={onRestart} className="ls-link" data-soft>
              {m.restart}
            </button>
            {onTrail && completionStatus !== 'failed' && <SeeTrailLink className="ls-link" />}
            {nextLessonUrl !== '/painel' && !onTrail && backToToday && (
              <Link href="/painel" className="ls-link" data-soft>
                {t.lesson.reader.backToToday}
              </Link>
            )}
          </div>
        </div>
      }
    >
      <section className="ls-close ls-enter" aria-labelledby="chapter-closing">
        <h2 id="chapter-closing" ref={headingRef} tabIndex={-1} className="ls-title">
          {m.verdict[verdict]}
        </h2>
        {toKeep ? (
          <p className="ls-voice">{format(m.missingMove, { move: label(toKeep) })}</p>
        ) : (
          lastWords.length > 0 && <ClosingWords lines={lastWords} />
        )}
        <PhaseClosedNote read={trailRead} />
        {!completion && completionStatus === 'failed' ? (
          <div className="mt-4 max-w-[60ch] border-l-2 border-reward-strong pl-4" role="alert">
            <p className="font-display font-semibold text-[20px] leading-snug text-ink-900">{m.notSaved}</p>
            <p className="mt-1 text-caption leading-relaxed text-ink-600">{m.notSavedHint}</p>
            <Button variant="secondary" className="mt-3" onClick={retryRecording}>
              <RefreshCcw className="w-4 h-4" aria-hidden />
              {m.saveAgain}
            </Button>
          </div>
        ) : (
          completion?.nextReview && <p className="ls-tidings">{format(t.pawn.lineBack, { when: whenBack(t.pawn, locale, completion.nextReview) })}</p>
        )}
      </section>
    </LessonSheet>
  )
}

const IDEA_TEXT = 'max-w-[60ch] font-display text-[18px] leading-[1.42] text-ink-800'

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
    <div>
      <div ref={ref} id={id} data-closing-words className={cn(!open && 'line-clamp-4')}>
        {lines.map((line, index) => (
          <SaidLine key={index} line={line} className={cn(IDEA_TEXT, index > 0 && 'mt-2')} />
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
