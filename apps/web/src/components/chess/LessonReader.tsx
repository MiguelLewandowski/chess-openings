'use client'

import { useEffect, type ReactNode } from 'react'
import Link from 'next/link'
import type { TrailProgress } from '@chess-openings/domain'
import { ChevronRight } from 'lucide-react'
import { PhaseClosedNote, SeeTrailLink, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { useLineEnded } from '@/hooks/useLineEnded'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { DueReview } from '@/lib/api-client'
import { coachComment, coachLine } from '@/lib/coach-message'
import { lastMoveSquares } from '@/lib/last-move'
import type { LessonIdeas } from '@/lib/lesson-closing'
import { findNode } from '@/lib/lesson-steps'
import { whenBack } from '@/lib/pawn'
import { reviewedTodayCookie } from '@/lib/review-session'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { useAnswering } from './Answering'
import { LessonEnd, type LessonEndProps } from './LessonEnd'
import { QuestionSlip, useQuestion, useSpokenQuestion } from './LessonQuestion'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { MemorySheet } from './MemorySheet'
import { NotationToggle } from './NotationToggle'
import { PlayedMove, Voice, useDrawnSentence } from './PlayAlong'
import { retryRecording } from './ProgressTracker'

// What the student plays without the arrow: the line from memory, its end and the training after it,
// or an author's card. Only presentation: the state machine and the scoring live in the store and the domain.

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

export default function LessonReader({ nextLessonUrl, onRewatch, trailStep = null, hasPawn = false, backToToday = true, ...props }: LessonReaderProps) {
  const { place, reviewable, applied, ideas, review } = props
  const { step, card, restartExercise } = useGameStore()
  const ended = useLineEnded()

  if (card) return <CardPage {...props} nextUrl={nextLessonUrl} trailStep={trailStep} backToToday={backToToday} />
  if (step === 'train') return <TrainPage place={place} reasons={ideas?.reasons} />
  if (!ended) return <MemorySheet place={place} instructed={!reviewable} applied={applied} review={review} />
  return <LessonEnd {...props} nextUrl={nextLessonUrl} hasPawn={hasPawn} trailStep={trailStep} onRestart={restartExercise} onRewatch={onRewatch} backToToday={backToToday} />
}

// The move the student found and what the course says of it.
function FoundMove({ move, said }: { move: ExerciseMove; said: string | null }) {
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const initialFen = useGameStore((s) => s.initialFen)
  const label = useMoveLabel()
  useDrawnSentence({ said, markers: move.visualMarkers })
  return (
    <div key={move.id}>
      <PlayedMove move={move} squares={lastMoveSquares(exerciseMoves, move.id, initialFen)} />
      {said && <Voice line={coachLine.text(said)} />}
      <p className="sr-only" role="status">
        {label(move)}. {said}
      </p>
    </div>
  )
}

// After the lesson's end, a move that got away asked again until it comes. Nothing here is recorded.
function TrainPage({ place, reasons }: { place: LessonPlace; reasons?: LessonIdeas['reasons'] }) {
  const { t } = useI18n()
  const { exerciseMoves, currentNodeId, status, playNextMove } = useGameStore()
  const answering = useAnswering()
  const question = useQuestion(reasons)
  const spoken = useSpokenQuestion(question, answering)
  const found = status === 'waiting' ? findNode(exerciseMoves, currentNodeId) : undefined
  return (
    <LessonSheet
      place={place}
      page={currentNodeId}
      onType={answering.onType}
      onNothing={answering.onNothing}
      foot={
        found ? (
          <button key="main" type="button" className="ls-button" data-go data-onward onClick={playNextMove}>
            {t.play.along.go}
            <ChevronRight aria-hidden />
          </button>
        ) : (
          (answering.pen ?? answering.foot)
        )
      }
    >
      {found ? <FoundMove move={found} said={coachComment(found) ?? reasons?.[found.fen] ?? null} /> : <AskedMove key={currentNodeId} question={question} answering={answering} spoken={spoken} />}
    </LessonSheet>
  )
}

function AskedMove({ question, answering, spoken }: { question: ReturnType<typeof useQuestion>; answering: ReturnType<typeof useAnswering>; spoken: string }) {
  return (
    <>
      <QuestionSlip question={question} answers={answering.answers} />
      <p className="sr-only" role="status">
        {spoken}
      </p>
    </>
  )
}

// An author's card: its question on a slip of paper, the move the student finds and why, the other
// side's reply when there is one, and at the end the day it comes back and one way on.
function CardPage({ place, margin, review, nextUrl, nextLabel, trail, trailStep, backToToday }: Pick<LessonReaderProps, 'place' | 'margin' | 'review' | 'nextLabel' | 'trail'> & { nextUrl: string; trailStep: string | null; backToToday: boolean }) {
  const { exerciseMoves, currentNodeId, startNodeId, status, playerColor, completion, completionStatus, playNextMove, restartExercise } = useGameStore()
  const { t, locale } = useI18n()
  const m = t.play
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  const answering = useAnswering()
  const question = useQuestion()
  const spoken = useSpokenQuestion(question, answering)
  const here = findNode(exerciseMoves, currentNodeId)
  // Between the student's move and the reply the page stays on the move and its sentence.
  const told = status !== 'idle' && status !== 'error' && currentNodeId !== startNodeId ? here : undefined
  const ended = status === 'completed'
  const failed = ended && completionStatus === 'failed' && !completion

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
      page={currentNodeId}
      onType={answering.onType}
      onNothing={answering.onNothing}
      foot={
        ended ? (
          <div data-closing-actions className="contents">
            {failed ? (
              <button type="button" className="ls-button" data-go data-onward onClick={retryRecording}>
                {m.close.retry}
              </button>
            ) : onTrail && trailEndAction(completion ? 'saved' : 'saving') === 'next' ? (
              <TrailNextButton read={trailRead} from={trailStep} className="ls-button h-auto! min-h-12 whitespace-normal!" />
            ) : (
              <Link href={onTrail ? TRAIL_PATH : nextUrl} className="ls-button" data-go data-onward>
                {onTrail ? t.trail.seeTrail : nextLabel}
                <ChevronRight aria-hidden />
              </Link>
            )}
            <div className="ls-second">
              {failed && (
                <Link href={nextUrl} className="ls-link" data-soft>
                  {nextLabel}
                </Link>
              )}
              <button type="button" onClick={restartExercise} className="ls-link" data-soft>
                {t.chess.result.restart}
              </button>
              {onTrail && !failed && <SeeTrailLink className="ls-link" />}
              {nextUrl !== '/painel' && !onTrail && backToToday && (
                <Link href="/painel" className="ls-link" data-soft>
                  {t.lesson.reader.backToToday}
                </Link>
              )}
            </div>
          </div>
        ) : told ? (
          <button key="main" type="button" className="ls-button" data-go data-onward onClick={playNextMove}>
            {playerColor === 'white' ? m.along.theirs.black : m.along.theirs.white}
            <ChevronRight aria-hidden />
          </button>
        ) : (
          (answering.pen ?? answering.foot)
        )
      }
    >
      {told ? <FoundMove key={told.id} move={told} said={coachComment(told)} /> : <AskedMove key={currentNodeId} question={question} answering={answering} spoken={spoken} />}
      {ended && (
        <>
          <p className="ls-aside" role="status">
            {failed ? m.close.offline : completion?.nextReview && format(t.pawn.lineBack, { when: whenBack(t.pawn, locale, completion.nextReview) })}
          </p>
          <PhaseClosedNote read={trailRead} />
          <details data-lesson-more className="group">
            <summary className="ls-more cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <ChevronRight className="group-open:rotate-90" aria-hidden />
              {m.along.more}
            </summary>
            <div className="ls-fold flex flex-col gap-3">
              <NotationToggle className="self-start" />
              {margin}
            </div>
          </details>
        </>
      )}
    </LessonSheet>
  )
}
