import { useEffect, useMemo, useState } from 'react'
import type { Drawing } from '@/lib/board/drawing'
import type { Square } from '@/lib/board/squares'
import { hintShapes, moveArrow } from '@/lib/board-shapes'
import { lastMoveSquares } from '@/lib/last-move'
import { findNode, firstChild, isAsking } from '@/lib/lesson-steps'
import { saidAgain } from '@/lib/look-back'
import { REFUTE_MS } from '@/lib/timing'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useGameStore, type Refutation } from '@/store/GameStore'

export interface BoardView {
  fen: string
  lastMove: [Square, Square] | undefined
  shapes: Drawing[]
  // The student may move a piece.
  open: boolean
  // The page speaks of the move on the board, so what it cites is drawn; otherwise the board gives nothing away.
  told: boolean
}

// What the lesson's board shows: the run's position, or for a while another one, the answer to a move
// that does not work, a move the student went back to look at or, at the lesson's end, the one that got away.
export function useBoardView(): BoardView {
  const { fen, status, step, card, currentNodeId, exerciseMoves, initialFen, hintLevel, lookingAt, back, playerColor } = useGameStore()
  const asking = useGameStore(isAsking)
  const drawing = useCommentSquares((s) => s.drawing)
  const refuted = useGameStore((s) => (s.status === 'error' ? s.refutation : null))
  // The student's move is seen on its square before the other side answers it.
  const [replied, setReplied] = useState<Refutation | null>(null)
  useEffect(() => {
    if (!refuted) return
    const timer = setTimeout(() => setReplied(refuted), REFUTE_MS)
    return () => clearTimeout(timer)
  }, [refuted])

  return useMemo(() => {
    const past = back ? findNode(exerciseMoves, back.nodeId) : undefined
    if (back && past) {
      const { drawings } = saidAgain(useGameStore.getState(), past, back.whole)
      return { fen: past.fen, lastMove: lastMoveSquares(exerciseMoves, past.id, initialFen), shapes: drawings, open: false, told: false }
    }
    if (refuted) {
      const shown = (replied === refuted && refuted.reply) || refuted
      return { fen: shown.fen, lastMove: shown.squares, shapes: [], open: false, told: false }
    }
    const kept = lookingAt === null ? undefined : findNode(exerciseMoves, lookingAt)
    if (kept) {
      const before = findNode(exerciseMoves, kept.parentId)?.fen ?? initialFen
      return { fen: kept.fen, lastMove: lastMoveSquares(exerciseMoves, kept.id, initialFen), shapes: moveArrow(before, kept.san), open: false, told: false }
    }
    const waiting = status === 'idle' || status === 'error'
    const told = step === 'recall' ? card && !waiting : !asking
    return {
      fen,
      lastMove: lastMoveSquares(exerciseMoves, currentNodeId, initialFen),
      shapes: told ? (drawing ?? []) : hintShapes(fen, firstChild(exerciseMoves, currentNodeId)?.san, hintLevel),
      open: waiting && (fen.split(' ')[1] === 'w') === (playerColor === 'white'),
      told,
    }
  }, [refuted, replied, lookingAt, back, exerciseMoves, initialFen, status, step, card, asking, fen, currentNodeId, drawing, hintLevel, playerColor])
}
