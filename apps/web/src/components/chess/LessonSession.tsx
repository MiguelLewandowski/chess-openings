'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useGameStore, type ExerciseMove, type SessionMode, type SetupOptions } from '@/store/GameStore'
import { browserSessionStorage, latchedReader, parsePendingReport, readPendingRaw } from '@/lib/pending-completion'
import type { LessonIdeas } from '@/lib/lesson-closing'
import LessonReader, { type QuickReviewInvite, type ReviewRun } from './LessonReader'
import ProgressTracker from './ProgressTracker'
import type { TrailProgress } from '@chess-openings/domain'

const subscribeNothing = () => () => {}

export interface SessionExercise {
  id: string
  initialFen: string
  moves: ExerciseMove[]
  intro?: string | null
}

// How every line opens: the demonstration is played along the arrow, one half-move and one comment
// at a time. The store ignores both marks in the practice, which is from memory.
export function sessionSetup(exercise: SessionExercise, mode: SessionMode): SetupOptions {
  return { exerciseId: exercise.id, intro: exercise.intro, mode, guided: true, pausedReplies: true }
}

// One lesson run: the student first plays the line along the arrow (watch), then from
// memory (practice).
// `watch` is absent for reviews and cards, which go straight to recall.
export default function LessonSession({
  watch,
  practice,
  nextUrl,
  nextLabel,
  reviewable = true,
  hasPawn = false,
  ideas,
  review,
  heading,
  margin,
  closingNote,
  playHref,
  trail,
  trailStep = null,
  quickReview,
  tracker = <ProgressTracker />,
  backToToday = true,
  compactPhone = false,
  loading,
}: {
  // The page's heading and margin notes, drawn by the server around the reader.
  heading: ReactNode
  margin?: ReactNode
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
  // Shown on the end screen under the result (the guest's invitation to keep the progress).
  closingNote?: ReactNode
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
  // On a phone the page stops at the comment (see LessonReader); on the landing.
  compactPhone?: boolean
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
  const [chosenMode, setMode] = useState<SessionMode | null>(null)
  // Saving the review refreshes the page, and the refreshed page no longer sees the line as due:
  // the way on is the one computed when the review opened.
  const [reviewWay] = useState(() => (review ? { review, nextUrl, nextLabel } : null))
  const mode: SessionMode = chosenMode ?? (watch && !pending ? 'watch' : 'practice')
  const setupExercise = useGameStore((s) => s.setupExercise)
  const restoreFinishedRun = useGameStore((s) => s.restoreFinishedRun)
  const initializedFor = useRef<string | null>(null)
  const restored = useRef(false)

  const exercise = mode === 'watch' && watch ? watch : practice

  useEffect(() => {
    // Only (re)initialize when the exercise or the stage changes. Recording a completion runs
    // a Server Action that refreshes the page and hands us new prop references; without this
    // guard they would reset the board right after the result screen appears.
    const key = `${mode}:${exercise.id}`
    if (initializedFor.current === key) return
    initializedFor.current = key
    setupExercise(exercise.initialFen, exercise.moves, sessionSetup(exercise, mode))
    // Read here, not from `pending`: a page that opens straight in practice (a review) gets here
    // while that still holds the server's null, and the guard above lets this run only once.
    const report = parsePendingReport(readPending(), practice.id)
    if (mode === 'practice' && report && !restored.current) {
      restored.current = true
      restoreFinishedRun(report)
    }
  }, [mode, exercise, setupExercise, readPending, practice.id, restoreFinishedRun])

  // Changing stage happens from buttons below the board. On a phone the board is then scrolled
  // out of view, and the student would play blind: bring the page back to the top, where the
  // board and the coach's first lines fit on one screen.
  const goTo = (next: SessionMode) => {
    setMode(next)
    if (window.scrollY > 0) {
      const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' })
    }
  }

  // Until the effect above runs, the store still holds its defaults (or the previous
  // exercise), and rendering the console from it would flash the wrong stage.
  const ready = useGameStore((s) => s.exerciseId === exercise.id && s.mode === mode)
  if (!ready && loading) return loading
  if (!ready) {
    return (
      <div aria-busy className="flex flex-col">
        {heading}
        <div className="mt-6 h-64 rounded-[6px] bg-paper-edge/50 animate-pulse" />
      </div>
    )
  }

  return (
    <>
      {tracker}
      <LessonReader
        heading={heading}
        margin={margin}
        nextLessonUrl={reviewWay?.nextUrl ?? nextUrl}
        nextLabel={reviewWay?.nextLabel ?? nextLabel}
        reviewable={reviewable}
        hasPawn={hasPawn}
        ideas={ideas}
        review={reviewWay?.review}
        closingNote={closingNote}
        playHref={playHref}
        trail={trail}
        trailStep={trailStep}
        quickReview={quickReview}
        onStartPractice={watch ? () => goTo('practice') : undefined}
        onRewatch={watch ? () => goTo('watch') : undefined}
        backToToday={backToToday}
        compactPhone={compactPhone}
      />
    </>
  )
}
