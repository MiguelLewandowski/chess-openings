'use client'

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { studentMoveCount } from '@chess-openings/domain'
import LessonSession, { type SessionExercise } from '@/components/chess/LessonSession'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { demoLine, withoutComments } from '@/components/chess/demo-line'
import { LessonFrame } from '@/components/chess/LessonFrame'
import { LessonSheet, type LessonPlace } from '@/components/chess/LessonSheet'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { ChessWrapper } from '@/lib/chess'
import { demoCompletion } from '@/lib/demo-completion'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { useGameStore } from '@/store/GameStore'
import { useMoveLabel } from '@/components/chess/PlayAlong'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

// The lesson screen of the app, on the landing's first screen: the same board, ribbon and page, with
// its buttons, sounds and closing. As in every lesson, the visitor plays the line along the arrow
// and then from memory. Nothing is recorded: the end screen gets its result from the domain's rules
// on this side (DemoCompletion) instead of the server's ProgressTracker.
export function HeroLesson({
  nextUrl,
  nextLabel,
  closingNote,
  className,
}: {
  nextUrl: string
  nextLabel: string
  // Under the closing's result: that nothing was kept, and the way to keep it.
  closingNote?: ReactNode
  className?: string
}) {
  const { t } = useI18n()
  const line = useMemo(() => demoLine(t.home.demo.comments), [t])
  const watch = useMemo<SessionExercise>(() => ({ id: 'demo-watch', initialFen: ChessWrapper.STARTING_FEN, moves: line }), [line])
  const practice = useMemo<SessionExercise>(
    () => ({ id: 'demo-practice', initialFen: ChessWrapper.STARTING_FEN, moves: withoutComments(line) }),
    [line],
  )

  const lessonRef = useRef<HTMLDivElement>(null)
  const live = useGameStore((s) => s.exerciseId === watch.id || s.exerciseId === practice.id)

  const place = { title: t.home.heroLesson.course }

  return (
    <div ref={lessonRef} id="hero-licao" className={className}>
      {/* The starting position as plain HTML: on a slow phone it is there seconds before the
          script that makes the board playable, which then takes its place. */}
      <LessonFrame
        embedded
        first={!live && <MiniBoard fen={ChessWrapper.STARTING_FEN} label={t.lesson.reader.start} className="absolute inset-0 rounded-none border-0 shadow-none" />}
      >
        <LessonSession
          place={place}
          watch={watch}
          practice={practice}
          nextUrl={nextUrl}
          nextLabel={nextLabel}
          tracker={<DemoCompletion lesson={lessonRef} />}
          hasPawn
          closingNote={closingNote}
          // A visitor has no day's page to go back to (it would send them to the login).
          backToToday={false}
          demo
          loading={<Opening place={place} first={line[0]} />}
        />
      </LessonFrame>
    </div>
  )
}

// The lesson's first words and its button where the page will put them, so what the server sends
// already reads as the lesson and nothing moves when the script arrives.
function Opening({ place, first }: { place: LessonPlace; first: SessionExercise['moves'][number] }) {
  const { t } = useI18n()
  const label = useMoveLabel()
  return (
    <LessonSheet
      place={place}
      page={null}
      foot={
        <button type="button" className="ls-button" disabled>
          {t.play.along.forMe}
        </button>
      }
    >
      <p className="ls-voice">{format(t.play.along.first, { move: label(first) })}</p>
    </LessonSheet>
  )
}

// The visitor's finished practice run gets the result the app would have recorded, so the
// closing (verdict, pawn, next review) is the real one.
function DemoCompletion({ lesson }: { lesson: RefObject<HTMLDivElement | null> }) {
  const status = useGameStore((s) => s.status)
  const mode = useGameStore((s) => s.mode)
  const completion = useGameStore((s) => s.completion)

  useEffect(() => {
    if (mode !== 'practice' || status !== 'completed' || completion) return
    const { mistakes, pieceHints, revealedMoves, bestCombo, exerciseMoves, setCompletion } = useGameStore.getState()
    void recordVisitorEvent('demo_done')
    setCompletion(demoCompletion({ mistakes, pieceHints, revealedMoves, bestCombo }, studentMoveCount(exerciseMoves)))
  }, [mode, status, completion])

  // On a phone the closing, with its pawn, is taller than what is left under the board: the page
  // follows it down to its button.
  useEffect(() => {
    const element = lesson.current
    if (!completion || !element || element.getBoundingClientRect().bottom <= window.innerHeight) return
    element.scrollIntoView({ block: 'end', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [completion, lesson])

  return null
}
