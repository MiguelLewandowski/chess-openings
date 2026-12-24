'use client'

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import Link from 'next/link'
import { isQueen, lessonVerdict, reviewQuality, studentMoveCount, type TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { useShallow } from 'zustand/react/shallow'
import { ChevronRight, RefreshCcw } from 'lucide-react'
import { useGameStore, type ExerciseMove, type GameStatus } from '@/store/GameStore'
import { Button, buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { ChessWrapper } from '@/lib/chess'
import { coachLine, moveLabel, type CoachLine } from '@/lib/coach-message'
import { lineMoves, mainLine } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { coachWords, lastStudentMove, practiceFeedback } from '@/lib/practice-feedback'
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
import { moveToKeep, type LessonIdeas } from '@/lib/lesson-closing'
import { pawnClosing, whenBack } from '@/lib/pawn'
import { PawnWalk } from './PawnWalk'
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
  place: LessonPlace
  // What goes in the margin under the text: the lesson's cards.
  margin?: ReactNode
  nextLessonUrl: string
  nextLabel: string
  reviewable: boolean
  // The lesson's own line: it moves the lesson's pawn. Off for a card and for a tutorial.
  hasPawn?: boolean
  // What the end screen can quote from the theory (see lesson-closing).
  ideas?: LessonIdeas
  review?: ReviewRun
  // At the foot of the end screen (the guest's invitation to keep the progress).
  closingNote?: ReactNode
  // Starts a game of the course's opening; absent for a course that has no opening to play.
  playHref?: string | null
  trail?: TrailProgress | null
  trailStep?: string | null
  quickReview?: QuickReviewInvite
  onRewatch?: () => void
  // The end screen's way back to the day's page; off for the landing's visitor, who has none.
  backToToday?: boolean
}

export default function LessonReader({ place, margin, nextLessonUrl, nextLabel, reviewable, hasPawn = false, ideas, review, closingNote, playHref, trail, trailStep = null, quickReview, onRewatch, backToToday = true }: LessonReaderProps) {
  const { comment, status, coached, exerciseMoves, currentNodeId, initialFen, playNextMove, restartExercise } = useGameStore()
  const { t } = useI18n()

  if (useLineEnded()) {
    return (
      <ChapterClosing
        place={place}
        comment={comment}
        reviewable={reviewable}
        hasPawn={hasPawn}
        ideas={ideas}
        review={review}
        nextLessonUrl={nextLessonUrl}
        nextLabel={nextLabel}
        note={closingNote}
        playHref={playHref}
        trail={trail}
        trailStep={trailStep}
        quickReview={quickReview}
        onRestart={restartExercise}
        onRewatch={onRewatch}
        backToToday={backToToday}
      />
    )
  }

  if (coached) return <MemorySheet place={place} instructed={!reviewable} review={review} />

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

// The end of a practice run, on one screen without scrolling: the verdict, the idea the lesson
// leaves (or, after a run that failed, the move that was missing), the lesson's pawn on its file
// and one way on. What ran out of the page: XP, goal, level, combo and stamps. They are still
// recorded; none of them helps the student decide what to do now.
function ChapterClosing({
  place,
  comment,
  reviewable,
  hasPawn,
  ideas,
  review,
  nextLessonUrl,
  nextLabel,
  note,
  playHref,
  trail,
  trailStep,
  quickReview,
  onRestart,
  onRewatch,
  backToToday,
}: {
  place: LessonPlace
  comment: CoachLine
  reviewable: boolean
  hasPawn: boolean
  ideas?: LessonIdeas
  review?: ReviewRun
  nextLessonUrl: string
  nextLabel: string
  note?: ReactNode
  playHref?: string | null
  trail?: TrailProgress | null
  trailStep: string | null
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
  const run = useGameStore(useShallow(({ mistakes, pieceHints, revealedMoves, missed, helped, exerciseMoves, playerColor }) => ({ mistakes, pieceHints, revealedMoves, missed, helped, exerciseMoves, playerColor })))
  const { t, locale } = useI18n()
  const m = t.chess.result
  const moveComments = useGameStore((s) => s.moveComments)
  // The practice's closing words (the last move's comment, e.g. "é afogamento"), never the generic end line.
  const lastWords = coachWords({ comment, moveComments }).filter((line) => !(line.kind === 'copy' && line.key === 'lessonCompleted'))
  // Known before the server answers, by the rule it will use, so the title never changes under the
  // reader's eyes. A tutorial teaches the rules: how long its line is does not matter.
  const quality = completion?.quality ?? reviewQuality(run, reviewable ? studentMoveCount(run.exerciseMoves) : undefined)
  const verdict = lessonVerdict({ quality, revealedMoves: run.revealedMoves }, { isTutorial: !reviewable })
  const toKeep = verdict === 'almost' ? moveToKeep(run.exerciseMoves, run) : null
  const promoted = completion?.pawn ? isQueen(completion.pawn.to) && completion.pawn.from < completion.pawn.to : false
  // The day's session ends with this review: the way on is the day's page, which tells what it moved.
  const sessionDone = review !== undefined && review.left === 0

  // Playing from the keyboard, the field the student typed in is gone: take focus to the verdict,
  // so the screen reader reads it and Tab goes on from here instead of from the top of the page.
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

  // The quick review, decided once per saved run: the effect writes the decision (in this
  // browser's storage) and the page reads it back as a snapshot, so rendering stays pure.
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
  const interlude = quickReview && offer?.show ? { ...quickReview, size: offer.size } : null

  return (
    <LessonSheet
      place={place}
      page="closing"
      foot={
        <div data-closing-actions className="w-full">
          {sessionDone && <p className="mb-2 text-caption text-ink-700">{t.lesson.reader.reviewsDone}</p>}
          <div>
            {interlude ? (
              <QuickReviewInterlude invite={interlude} nextUrl={nextLessonUrl} nextLabel={nextLabel} />
            ) : onTrail && trailEndAction(completionStatus === 'failed' ? 'failed' : completion ? 'saved' : 'saving') === 'next' ? (
              <TrailNextButton read={trailRead} from={trailStep} className="w-full" />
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
          </div>
          {/* A review session goes on to its next card, and the trail to its next step: no fork there. */}
          {playHref && !onTrail && !review && completionStatus !== 'failed' && (
            // A plain link: the address is a redirect made on the server, not a page of the app.
            <a href={playHref} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'mt-2 w-full' })}>
              {t.chess.sparring.playOpening}
            </a>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-5 text-caption font-semibold text-ink-600">
            {onTrail && completionStatus !== 'failed' && <SeeTrailLink className="py-1.5 text-ink-600 hover:text-ink-900" />}
            <button type="button" onClick={onRestart} className="py-1.5 hover:text-ink-900">
              {m.restart}
            </button>
            {onRewatch && (
              <button type="button" onClick={onRewatch} className="py-1.5 hover:text-ink-900">
                {m.rewatch}
              </button>
            )}
            {nextLessonUrl !== '/painel' && !onTrail && backToToday && (
              <Link href="/painel" className="py-1.5 text-ink-600 hover:text-ink-900">
                {t.lesson.reader.backToToday}
              </Link>
            )}
          </div>
        </div>
      }
    >
      <section className="ls-enter flex min-h-full flex-col" aria-labelledby="chapter-closing">
        <h2 id="chapter-closing" ref={headingRef} tabIndex={-1} className="ls-title">
          {promoted ? t.pawn.queen.title : m.verdict[verdict]}
        </h2>

        <div className="mt-1">
          {promoted && completion ? (
            <p className={IDEA_TEXT}>{pawnClosing(t.pawn, locale, completion)?.headline}</p>
          ) : toKeep ? (
            <MoveToKeep move={toKeep} reason={ideas?.reasons[toKeep.fen]} />
          ) : ideas?.idea ? (
            <SaidLine line={coachLine.text(ideas.idea)} className={IDEA_TEXT} />
          ) : (
            lastWords.length > 0 && <ClosingWords lines={lastWords} />
          )}
        </div>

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
        ) : hasPawn ? (
          <div className="mt-4 flex flex-col">
            <PawnWalk completion={completion} side={run.playerColor} className="ls-pawn" />
          </div>
        ) : (
          // A card has no pawn: only the day it comes back.
          completion?.nextReview && <p className="mt-3 text-body text-ink-700">{format(t.pawn.lineBack, { when: whenBack(t.pawn, locale, completion.nextReview) })}</p>
        )}
        {note}
      </section>
    </LessonSheet>
  )
}

const IDEA_TEXT = 'max-w-[60ch] font-display text-[18px] leading-[1.42] text-ink-800'

// After a run that failed, the move that was missing takes the place of the lesson's idea: its
// name, as the course writes it, and the reason the line plays it.
function MoveToKeep({ move, reason }: { move: ExerciseMove; reason?: string }) {
  const { t } = useI18n()
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const name = formatMoves(moveLabel(move.san, move.fen, courseLanguage), style, courseLanguage)
  const [before, after] = t.chess.result.missingMove.split('{move}')
  return (
    <>
      <p className={IDEA_TEXT}>
        {before}
        <strong className="moves font-semibold text-ink-900">{name}</strong>
        {after}
      </p>
      {reason && <SaidLine line={coachLine.text(reason)} className={cn(IDEA_TEXT, 'mt-1 line-clamp-4')} />}
    </>
  )
}

// "Quick review": the cards due today, offered between two lessons as Duolingo does in its path.
// It takes the place of the next lesson's button, which waits right under it.
export function QuickReviewInterlude({ invite, nextUrl, nextLabel }: { invite: QuickReviewInvite & { size: number }; nextUrl: string; nextLabel: string }) {
  const { t, locale } = useI18n()
  const q = t.lesson.reader.quick
  return (
    <div data-quick-review>
      <Link href={quickReviewStart(invite.first, invite.size, invite.back)} className={buttonClasses({ size: 'lg', className: 'w-full' })}>
        {plural(locale, invite.size, q.play)}
        <ChevronRight className="w-5 h-5" aria-hidden />
      </Link>
      <p className="mt-2 text-caption text-ink-600">
        {format(q.detail, { minutes: reviewMinutes(invite.size) })}{' '}
        <Link href={nextUrl} className="link-pen">
          {format(q.skip, { next: nextLabel })}
        </Link>
      </p>
    </div>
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
