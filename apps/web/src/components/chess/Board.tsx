'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useGameStore } from '@/store/GameStore'
import { allMentions, useCommentSquares } from '@/store/CommentSquaresStore'
import { useMoveSounds } from '@/hooks/useMoveSounds'
import type { Square } from '@/lib/board/squares'
import { hintShapes } from '@/lib/board-shapes'
import { ChessWrapper } from '@/lib/chess'
import { commentHighlights } from '@/lib/comment-squares'
import { lastMoveSquares } from '@/lib/last-move'
import { ALSO_SERVES_MS, REFUSED_MS } from '@/lib/timing'
import { ChessBoard } from './board/ChessBoard'

// A move a lesson refused, still on its square for a moment so that it is seen.
interface Refused {
  // The position it was tried in: with any other, it is over.
  in: string
  fen: string
  move: [Square, Square]
}

// The board of the lesson and of the drills, fed by the store.
export default function Board() {
  const { fen, status, step, playerColor, currentNodeId, exerciseMoves, initialFen, hintLevel } = useGameStore()
  const drawing = useCommentSquares((s) => s.drawing)
  const [tried, setTried] = useState<Refused | null>(null)
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(pause.current), [])
  useMoveSounds(fen, playerColor)

  const refused = tried?.in === fen ? tried : null
  const canMove = !refused && fen.split(' ')[1] === playerColor[0] && (status === 'idle' || status === 'error')
  const moves = useMemo(() => (canMove ? ChessWrapper.getLegalMovesMap(fen) : undefined), [canMove, fen])
  const lastMove = useMemo(() => lastMoveSquares(exerciseMoves, currentNodeId, initialFen), [exerciseMoves, currentNodeId, initialFen])
  const next = exerciseMoves.find((move) => move.parentId === currentNodeId)
  // From memory the board gives nothing away: only the hint the student asked for.
  const drawings = step === 'recall' ? hintShapes(fen, next?.san, hintLevel) : (drawing ?? undefined)

  // The squares the comment on screen cites, framed; the one pointed at in the text, stronger.
  // A circle drawn for the sentence already marks its square.
  const sources = useCommentSquares((s) => s.sources)
  const focused = useCommentSquares((s) => s.focused?.squares ?? null)
  const marks = useMemo(() => {
    if (step !== 'recall' && drawing === null) return undefined
    const circled = (drawing ?? []).filter((drawn) => !drawn.to).map((drawn) => drawn.from)
    return commentHighlights({ mentions: allMentions(sources), circled, focused })
  }, [step, drawing, sources, focused])

  function play(from: Square, to: Square) {
    if (useGameStore.getState().handlePlayerMove(from, to)) return
    const { coached, comment } = useGameStore.getState()
    const attempt = coached ? ChessWrapper.playMove(fen, { from, to, promotion: 'q' }) : null
    if (!attempt) return
    const alsoServes = comment.kind === 'move' && comment.key === 'alsoServes'
    clearTimeout(pause.current)
    setTried({ in: fen, fen: attempt.newFen, move: [from, to] })
    pause.current = setTimeout(() => setTried(null), alsoServes ? ALSO_SERVES_MS : REFUSED_MS)
  }

  // Whoever already goes for another move does not wait for the refused one: it returns before the
  // board reads the touch, which would otherwise be lost.
  function takeBack() {
    if (!refused) return
    clearTimeout(pause.current)
    flushSync(() => setTried(null))
  }

  return (
    <div className="h-full w-full" onPointerDownCapture={takeBack}>
      {/* Until the script opens an exercise there is no position to show. */}
      {exerciseMoves.length > 0 && (
        <ChessBoard
          fen={refused?.fen ?? fen}
          side={playerColor}
          moves={moves}
          onMove={play}
          lastMove={refused?.move ?? lastMove}
          drawings={drawings}
          marks={marks}
          drawable
        />
      )}
    </div>
  )
}
