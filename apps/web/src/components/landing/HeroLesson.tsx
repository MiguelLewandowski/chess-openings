'use client'

import { useEffect, useMemo, type CSSProperties, type ReactNode } from 'react'
import Board from '@/components/chess/Board'
import BoardFrame from '@/components/chess/BoardFrame'
import LessonSession, { type SessionExercise } from '@/components/chess/LessonSession'
import { demoLine, withoutComments } from '@/components/chess/demo-line'
import { NotebookSheet } from '@/components/notebook'
import { ChessWrapper } from '@/lib/chess'
import { cn } from '@/lib/cn'
import { demoCompletion } from '@/lib/demo-completion'
import { useGameStore } from '@/store/GameStore'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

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

  const heading = (
    <div>
      <p className="hidden @4xl:block mb-1 text-caption font-semibold text-ink-500">{format(t.lesson.reader.lessonNumber, { number: 1 })}</p>
      <h2 className="font-display font-semibold text-sub leading-tight text-ink-900">{t.home.heroLesson.course}</h2>
    </div>
  )

  return (
    <div id="hero-licao" className={cn('@container', className)} style={{ '--hero-board': board } as CSSProperties}>
      <div className="grid grid-cols-1 gap-3 sm:gap-5 @4xl:grid-cols-[var(--hero-board)_minmax(22rem,1fr)] @4xl:grid-rows-[minmax(0,1fr)] @4xl:h-(--hero-board) @4xl:justify-center">
        <figure className="m-0 min-w-0">
          <BoardFrame inked className="w-full aspect-square">
            <Board />
          </BoardFrame>
        </figure>
        <NotebookSheet
          ruled={false}
          as="section"
          className="min-w-0 px-5 pt-4 pb-4 sm:px-8 @4xl:flex @4xl:flex-col @4xl:min-h-0 @4xl:overflow-hidden @4xl:px-6 @4xl:pt-5 @4xl:pb-5"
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
            tracker={<DemoCompletion />}
            closingNote={closingNote}
            // A visitor has no day's page to go back to (it would send them to the login).
            backToToday={false}
            // On a phone, "Próximo lance" right under the comment: the title above names the lesson.
            compactPhone
          />
        </NotebookSheet>
      </div>
    </div>
  )
}

// The visitor's finished practice run gets the result the app would have recorded, so the
// closing (verdict, XP, next review) is the real one.
function DemoCompletion() {
  const status = useGameStore((s) => s.status)
  const mode = useGameStore((s) => s.mode)
  const completion = useGameStore((s) => s.completion)

  useEffect(() => {
    if (mode !== 'practice' || status !== 'completed' || completion) return
    const { mistakes, pieceHints, revealedMoves, bestCombo, setCompletion } = useGameStore.getState()
    setCompletion(demoCompletion({ mistakes, pieceHints, revealedMoves, bestCombo }))
  }, [mode, status, completion])

  return null
}
