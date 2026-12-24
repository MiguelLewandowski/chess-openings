'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { browserSessionStorage, latchedReader, parsePendingReport, readPendingRaw } from '@/lib/pending-completion'
import type { LessonIdeas } from '@/lib/lesson-closing'
import { mainLine } from '@/lib/lesson-reader'
import type { LessonStep } from '@/lib/lesson-steps'
import { KnownStart, LessonOpening, type LessonOpeningCopy } from './LessonOpening'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { PlayAlong } from './PlayAlong'
import { useOpponentReveal } from '@/hooks/useOpponentReveal'
import { usePracticeSounds } from '@/hooks/usePracticeSounds'
import LessonReader, { type QuickReviewInvite, type ReviewRun } from './LessonReader'
import type { LessonEndProps } from './LessonEnd'
import ProgressTracker from './ProgressTracker'
import type { TrailProgress } from '@chess-openings/domain'

const subscribeNothing = () => () => {}

export interface SessionExercise {
  id: string
  initialFen: string
  moves: ExerciseMove[]
  intro?: string | null
}

// One lesson run: it opens by its end, the student plays the line along the arrow (watch) and then
// from memory (practice). A card has only its question; a review starts from memory.
export default function LessonSession({
  opening,
  knownMoves = 0,
  fromMemory = false,
  watch,
  practice,
  nextUrl,
  nextLabel,
  reviewable = true,
  hasPawn = false,
  ideas,
  review,
  place,
  margin,
  invites,
  playHref,
  trail,
  trailStep = null,
  quickReview,
  tracker = <ProgressTracker />,
  backToToday = true,
  demo = false,
  loading,
}: {
  // The page's heading, and the notes drawn by the server for its margin.
  place: LessonPlace
  margin?: ReactNode
  // What the lesson promises before it begins; the landing's starts at the first move.
  opening?: LessonOpeningCopy
  // Half-moves from the start already practised in another lesson: they play by themselves.
  knownMoves?: number
  // A line on its day, or an exercise asked for by its address: memory first.
  fromMemory?: boolean
  watch: SessionExercise | null
  practice: SessionExercise
  nextUrl: string
  nextLabel: string
  // False for a tutorial lesson, which never comes back as a review.
  reviewable?: boolean
  // See LessonReader.
  hasPawn?: boolean
  ideas?: LessonIdeas
  // Set when this run is a review of the day's session (see review-session).
  review?: ReviewRun
  // What the lesson's end may invite to (see LessonEnd).
  invites?: LessonEndProps['invites']
  playHref?: string | null
  // Opened as a step of the beginner trail: the trail as the lesson opened, so its end leads
  // straight to the next step.
  trail?: TrailProgress | null
  // The trail step this lesson belongs to (see trailStepOfLesson), for a click before the re-read.
  trailStep?: string | null
  // The cards due today a lesson's end may offer as a quick review (see quick-review).
  quickReview?: QuickReviewInvite
  // What records a finished practice run: the server's ProgressTracker; the landing's lesson,
  // played without an account, passes its own (see HeroLesson).
  tracker?: ReactNode
  // The end screen's way back to the day's page (see LessonReader); off on the landing.
  backToToday?: boolean
  // On the landing, whose visitor has no game to open from here (see PlayAlong).
  demo?: boolean
  // What the server draws in the reader's place, until the script opens the exercise.
  loading?: ReactNode
}) {
  // A practice run finished on this tab whose result never reached the server (a deploy came
  // in mid-lesson, the network dropped): the page opens at its end and records it again. The
  // first report seen is kept for the life of the page: once it is saved it leaves storage,
  // and the page must not fall back to the demonstration when the Server Action refreshes it.
  const readPending = useMemo(() => latchedReader(() => readPendingRaw(browserSessionStorage(), practice.id)), [practice.id])
  const pendingRaw = useSyncExternalStore(subscribeNothing, readPending, () => null)
  const pending = useMemo(() => parsePendingReport(pendingRaw, practice.id), [pendingRaw, practice.id])
  // The part of the lesson chosen by a button. Saving the run refreshes the page, which then sees a
  // line no longer due: how the lesson opened is the one of when it opened.
  const [chosen, setChosen] = useState<LessonStep | null>(null)
  const [firstStep] = useState<LessonStep>(!watch || fromMemory ? 'recall' : opening ? 'open' : 'play')
  // Saving the review refreshes the page, and the refreshed page no longer sees the line as due:
  // the way on is the one computed when the review opened.
  const [reviewWay] = useState(() => (review ? { review, nextUrl, nextLabel } : null))
  const step: LessonStep = chosen ?? (pending ? 'recall' : firstStep)
  const setupExercise = useGameStore((s) => s.setupExercise)
  const restoreFinishedRun = useGameStore((s) => s.restoreFinishedRun)
  useOpponentReveal()
  usePracticeSounds()
  const initializedFor = useRef<string | null>(null)
  const restored = useRef(false)

  const exercise = step !== 'recall' && watch ? watch : practice
  const known = step === 'recall' && watch ? sharedStart(watch, practice, knownMoves) : knownMoves

  useEffect(() => {
    // Only (re)initialize when the exercise or the stage changes. Recording a completion runs
    // a Server Action that refreshes the page and hands us new prop references; without this
    // guard they would reset the board right after the result screen appears.
    const key = `${step}:${exercise.id}`
    if (initializedFor.current === key) return
    initializedFor.current = key
    setupExercise(exercise.initialFen, exercise.moves, { exerciseId: exercise.id, intro: exercise.intro, step, knownMoves: known, coached: watch !== null })
    // Read here, not from `pending`: a page that opens straight in practice (a review) gets here
    // while that still holds the server's null, and the guard above lets this run only once.
    const report = parsePendingReport(readPending(), practice.id)
    if (step === 'recall' && report && !restored.current) {
      restored.current = true
      restoreFinishedRun(report)
    }
  }, [step, exercise, known, watch, setupExercise, readPending, practice.id, restoreFinishedRun])

  // Until the effect above runs, the store still holds its defaults (or the previous
  // exercise), and rendering the console from it would flash the wrong stage.
  const ready = useGameStore((s) => s.exerciseId === exercise.id && (s.step === 'recall') === (step === 'recall'))
  const part = useGameStore((s) => s.step)
  const onRecall = () => setChosen('recall')
  const line = useMemo(() => (watch ? mainLine(watch.moves) : []), [watch])
  // The opening needs nothing from the store: the server already draws it.
  if (opening && step === 'open' && (!ready || part === 'open')) return <LessonOpening place={place} opening={opening} line={line} onRecall={onRecall} />
  if (!ready && loading) return loading
  if (!ready) {
    return (
      <LessonSheet place={place} page={null} foot={null}>
        <div aria-busy className="mt-2 h-32 animate-pulse rounded-[6px] bg-paper-edge/50" />
      </LessonSheet>
    )
  }

  if (part === 'known') return <KnownStart place={place} />
  if (step !== 'recall') return <PlayAlong place={place} margin={margin} demo={demo} onRecall={onRecall} />

  return (
    <>
      {tracker}
      <LessonReader
        place={place}
        margin={margin}
        nextLessonUrl={reviewWay?.nextUrl ?? nextUrl}
        nextLabel={reviewWay?.nextLabel ?? nextLabel}
        reviewable={reviewable}
        hasPawn={hasPawn}
        ideas={ideas}
        review={reviewWay?.review}
        invites={invites}
        playHref={playHref}
        trail={trail}
        trailStep={trailStep}
        quickReview={quickReview}
        onRewatch={watch ? () => setChosen('play') : undefined}
        backToToday={backToToday}
      />
    </>
  )
}

// How much of the known start the practice shares: an ending is practised from another position, and
// a review may leave the line before the known start is over.
function sharedStart(watch: SessionExercise, practice: SessionExercise, knownMoves: number): number {
  if (watch.initialFen !== practice.initialFen) return 0
  const line = mainLine(watch.moves)
  const apart = mainLine(practice.moves).findIndex((move, index) => move.san !== line[index]?.san)
  return apart < 0 ? knownMoves : Math.min(knownMoves, apart)
}
