'use client'

import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { studentMoveCount } from '@chess-openings/domain'
import { ChevronRight } from 'lucide-react'
import Board from '@/components/chess/Board'
import BoardFrame from '@/components/chess/BoardFrame'
import LessonSession, { type SessionExercise } from '@/components/chess/LessonSession'
import { recordVisitorEvent } from '@/app/actions/metrics.actions'
import { demoLine, withoutComments } from '@/components/chess/demo-line'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { NotebookSheet } from '@/components/notebook'
import { Button } from '@/components/ui'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { demoCompletion } from '@/lib/demo-completion'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { useGameStore } from '@/store/GameStore'
import { useI18n } from '@/i18n/client'

// The lesson screen of the app, on the landing's first screen: the same walnut-framed board, the
// same page of the notebook (LessonReader through LessonSession) with its buttons, combo, sounds
// and closing. The demonstration goes one half-move at a time, each with its comment: the visitor
// plays White's move on the board (guided, the move drawn as an arrow) or taps "next", and Black's
// reply waits for the next "next" (pausedReplies). Then the visitor plays the line from memory. Nothing is recorded: the end screen gets its result from the
// domain's rules on this side (DemoCompletion) instead of the server's ProgressTracker.
// `board` is the board's side from the two-column layout (a CSS length); the page beside it takes
// the rest, at least 22rem, as on the lesson page. Below that layout (a phone) the board takes
// the width and the page follows under it.
export function HeroLesson({
  board,
  nextUrl,
  nextLabel,
  closingNote,
  className,
}: {
  board: string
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

  const heading = (
    <div>
      <h2 className="font-display font-semibold text-sub leading-tight text-ink-900">{t.home.heroLesson.course}</h2>
    </div>
  )

  return (
    <div ref={lessonRef} id="hero-licao" className={cn('@container', className)} style={{ '--hero-board': board } as CSSProperties}>
      <div className="grid grid-cols-1 gap-2 sm:gap-5 @4xl:grid-cols-[var(--hero-board)_minmax(22rem,1fr)] @4xl:grid-rows-[minmax(0,1fr)] @4xl:h-(--hero-board) @4xl:justify-center">
        {/* On a phone the board gives way to the comment and "Próximo lance" on a short screen (the
            browser's bars count: svh). 24.25rem is all that is not board on that first screen. */}
        <figure className="m-0 min-w-0 w-full mx-auto max-w-[max(15rem,calc(100svh-24.25rem))] @4xl:max-w-none">
          <BoardFrame inked className="w-full aspect-square">
            {/* The starting position as plain HTML: on a slow phone it is there seconds before the
                script that makes the board playable, which then takes its place. */}
            {!live && (
              <MiniBoard fen={ChessWrapper.STARTING_FEN} label={t.lesson.reader.start} className="absolute inset-0 rounded-none border-0 shadow-none" />
            )}
            <Board />
          </BoardFrame>
        </figure>
        <NotebookSheet
          ruled={false}
          as="section"
          className="min-w-0 px-5 pt-3 pb-2 sm:px-8 sm:pt-4 @4xl:flex @4xl:flex-col @4xl:min-h-0 @4xl:overflow-hidden @4xl:px-6 @4xl:pt-5 @4xl:pb-5"
        >
          <LessonSession
            heading={heading}
            watch={watch}
            practice={practice}
            nextUrl={nextUrl}
            nextLabel={nextLabel}
            guided
            // One half-move at a time: White's move with its comment, then Black's on "next".
            pausedReplies
            tracker={<DemoCompletion lesson={lessonRef} />}
            hasPawn
            closingNote={closingNote}
            // A visitor has no day's page to go back to (it would send them to the login).
            backToToday={false}
            // On a phone, "Próximo lance" right under the comment: the title above names the lesson.
            compactPhone
            loading={<Opening heading={heading} />}
          />
        </NotebookSheet>
      </div>
    </div>
  )
}

// The lesson's first words and its button where the reader will put them, so the page the server
// sends already reads as the lesson and nothing moves when the script arrives.
function Opening({ heading }: { heading: ReactNode }) {
  const { t } = useI18n()
  return (
    <div aria-busy className="flex flex-col @4xl:flex-1 @4xl:min-h-0">
      <div className="hidden @4xl:block @4xl:shrink-0">{heading}</div>
      <div className="pb-2 @4xl:pb-0 @4xl:flex-1 @4xl:-mx-6 @4xl:px-6 @4xl:mt-3 @4xl:border-t @4xl:border-paper-edge">
        <p className="mt-0.5 @4xl:mt-3 font-display font-semibold text-[22px] leading-tight text-ink-700">{t.lesson.reader.start}</p>
        <p className="mt-3 max-w-[60ch] font-display text-[17px] leading-[1.55] @4xl:text-[18px] @4xl:leading-[1.5] text-ink-900">{t.chess.narration.guidedStepStart}</p>
      </div>
      <div data-lesson-actions className="mt-6 -mx-5 border-t border-paper-edge px-5 pt-2 pb-2 sm:-mx-8 sm:px-8 @4xl:mx-0 @4xl:mt-0 @4xl:px-0 @4xl:pt-3 @4xl:pb-8">
        <Button size="lg" disabled className="w-full">
          {t.chess.coach.nextMove}
          <ChevronRight className="w-5 h-5" aria-hidden />
        </Button>
      </div>
    </div>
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
