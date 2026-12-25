'use client'

import { ChessWrapper } from '@/lib/chess'
import { lastMoveSquares } from '@/lib/last-move'
import { mainLine } from '@/lib/lesson-reader'
import { knownInPractice, studentSide } from '@/lib/lesson-steps'
import { useGameStore } from '@/store/GameStore'
import type { SessionExercise } from './LessonSession'
import { ChessBoard } from './board/ChessBoard'

// The position the lesson opens with, drawn by the server: on a slow phone it is there seconds before the
// script that makes the board playable, which then takes its place.
// `at`: the end of the line, or where the student starts to play it.
export function FirstPosition({ watch, practice, knownMoves = 0, at, label }: { watch: SessionExercise | null; practice: SessionExercise; knownMoves?: number; at: 'end' | 'start'; label: string }) {
  const live = useGameStore((s) => s.exerciseId === practice.id || (watch !== null && s.exerciseId === watch.id))
  if (live) return null
  const shown = at === 'end' && watch ? watch : practice
  const line = mainLine(shown.moves)
  const last = at === 'end' ? line[line.length - 1] : line[knownInPractice(watch, practice, knownMoves) - 1]
  return (
    <div className="absolute inset-0">
      <ChessBoard
        fen={last?.fen ?? shown.initialFen ?? ChessWrapper.STARTING_FEN}
        side={studentSide(shown.initialFen, shown.moves)}
        lastMove={last && lastMoveSquares(line, last.id, shown.initialFen)}
        label={label}
      />
    </div>
  )
}
