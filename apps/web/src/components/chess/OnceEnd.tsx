'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import type { TrailProgress } from '@chess-openings/domain'
import { PhaseClosedNote, TrailNextButton, useTrailAdvance } from '@/components/trail/TrailNext'
import { useI18n } from '@/i18n/client'
import { coachLine } from '@/lib/coach-message'
import { sounds } from '@/lib/sound'
import { practiceFinishSound } from '@/lib/sound-cues'
import { TRAIL_PATH, trailEndAction } from '@/lib/trail'
import { useGameStore } from '@/store/GameStore'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { Voice } from './PlayAlong'
import { retryRecording } from './ProgressTracker'

interface OnceEndProps {
  place: LessonPlace
  // What the student leaves with; null when nobody wrote it.
  takeaway: string | null
  nextUrl: string
  nextLabel: string
  // Keeping the progress of a guest.
  invite?: ReactNode
  // The rest of a paid course, after its last free lesson (see LessonEnd).
  offer?: ReactNode
  trail?: TrailProgress | null
  trailStep: string | null
}

// The end of a lesson that is played once: the sentence that stays and one way on. There was nothing
// to remember, so there is no verdict, no pawn and no day it comes back.
export function OnceEnd({ place, takeaway, nextUrl, nextLabel, invite, offer, trail, trailStep }: OnceEndProps) {
  const { t } = useI18n()
  const c = t.play.close
  const { completion, completionStatus, exerciseMoves, currentNodeId, restartExercise } = useGameStore()
  const failed = completionStatus === 'failed' && !completion
  const { onTrail, read: trailRead, refresh: readTrail } = useTrailAdvance(trail)
  // Saving the lesson refreshes the page, which then knows another way on: the one it opened with stays.
  const [way] = useState({ nextUrl, nextLabel })
  const saved = completion !== null
  useEffect(() => {
    if (onTrail && saved) void readTrail()
  }, [onTrail, saved, readTrail])

  const last = exerciseMoves.find((move) => move.id === currentNodeId)
  const mate = last !== undefined && practiceFinishSound(last) === 'mate'
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    sounds.page()
    const chord = window.setTimeout(mate ? sounds.mate : sounds.complete, 260)
    return () => window.clearTimeout(chord)
  }, [mate])

  return (
    <LessonSheet
      place={place}
      page="closing"
      foot={
        <div data-closing-actions className="contents">
          {failed ? (
            <button type="button" className="ls-button" data-go data-onward onClick={retryRecording}>
              {c.retry}
            </button>
          ) : offer ? (
            offer
          ) : onTrail && trailEndAction(saved ? 'saved' : 'saving') === 'next' ? (
            <TrailNextButton read={trailRead} from={trailStep} className="ls-button h-auto! min-h-12 whitespace-normal!" />
          ) : (
            <Link href={onTrail ? TRAIL_PATH : way.nextUrl} className="ls-button" data-go data-onward>
              {onTrail ? t.trail.seeTrail : way.nextLabel}
              <ChevronRight aria-hidden />
            </Link>
          )}
          <div className="ls-second">
            {invite}
            <button type="button" className="ls-link" data-soft data-end onClick={restartExercise}>
              {c.playAgain}
            </button>
          </div>
        </div>
      }
    >
      <section className="ls-close ls-enter">
        <h2 ref={heading} tabIndex={-1} className="ls-title">
          {c.done}
        </h2>
        {takeaway && <Voice line={coachLine.text(takeaway)} />}
        <p className="ls-tidings" role="status">
          {failed && c.offline}
        </p>
        <PhaseClosedNote read={trailRead} />
      </section>
    </LessonSheet>
  )
}
