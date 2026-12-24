'use client'

import { useGameStore } from '@/store/GameStore'
import { useEffect, useRef } from 'react'

import { Chessground } from 'chessground'
import { Api } from 'chessground/api'
import { ChessWrapper } from '@/lib/chess'
import { hintShapes } from '@/lib/board-shapes'
import { commentHighlights } from '@/lib/comment-squares'
import { lastMoveSquares } from '@/lib/last-move'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { setBoard } from '@/lib/turn-board'
import { allMentions, useCommentSquares } from '@/store/CommentSquaresStore'
import type { Key } from 'chessground/types'
import { useMoveSounds } from '@/hooks/useMoveSounds'

export default function Board() {
  const { fen, status, step, playerColor, currentNodeId, exerciseMoves, initialFen, hintLevel } = useGameStore()
  const drawing = useCommentSquares((s) => s.drawing)
  const boardRef = useRef<HTMLDivElement>(null)

  const cgRef = useRef<Api | null>(null)
  useMoveSounds(fen, playerColor)

  useEffect(() => {
    if (!boardRef.current || cgRef.current) return

    const { fen: currentFen, playerColor: color } = useGameStore.getState()

    cgRef.current = Chessground(boardRef.current, {
      fen: currentFen,
      turnColor: color,
      orientation: color,
      animation: { enabled: !prefersReducedMotion() },
      premovable: { enabled: false },
      movable: { color, free: false, dests: ChessWrapper.getLegalMovesMap(currentFen) },
      events: {
        move: (orig, dest) => {
          const ok = useGameStore.getState().handlePlayerMove(orig, dest)
          if (ok) return
          const { fen: storeFen, playerColor: storeColor, exerciseMoves: moves, currentNodeId: nodeId, initialFen: startFen } = useGameStore.getState()
          cgRef.current?.set({
            fen: storeFen,
            turnColor: storeColor,
            // The refused move goes back and so do its lit squares: the last move is the line's.
            lastMove: lastMoveSquares(moves, nodeId, startFen),
            movable: { color: storeColor, free: false, dests: ChessWrapper.getLegalMovesMap(storeFen) },
          })
        },
      },
    })

    return () => {
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [])


  useEffect(() => {
    if (!cgRef.current) return

    const isWhiteTurn = fen.split(' ')[1] === 'w'
    const color = isWhiteTurn ? 'white' : 'black'
    const canMove = color === playerColor && (status === 'idle' || status === 'error')
    const nextMove = exerciseMoves.find((m) => m.parentId === currentNodeId)

    setBoard(cgRef.current, {
      fen,
      // Set on every change, not only at mount: moving between exercises (e.g. from a
      // White lesson to a card, or across repertoires) reuses this board.
      orientation: playerColor,
      turnColor: color,
      lastMove: lastMoveSquares(exerciseMoves, currentNodeId, initialFen),
      premovable: { enabled: false },
      movable: {
        color: playerColor,
        free: false,
        dests: canMove ? ChessWrapper.getLegalMovesMap(fen) : new Map(),
      },
      drawable: {
        enabled: true,
        visible: true,
        // From memory the board gives nothing away: only the hint the student asked for.
        autoShapes: step !== 'recall' ? (drawing ?? []) : hintShapes(fen, nextMove?.san, hintLevel),
      },
    })
  }, [fen, status, step, playerColor, currentNodeId, exerciseMoves, initialFen, hintLevel, drawing])

  // The squares the comment on screen cites, framed; the one pointed at in the text, stronger.
  // A circle drawn for the sentence already marks its square.
  const sources = useCommentSquares((s) => s.sources)
  const focused = useCommentSquares((s) => s.focused?.squares ?? null)
  const quiet = step !== 'recall' && drawing === null
  useEffect(() => {
    const circled = (drawing ?? []).filter((shape) => !shape.dest).map((shape) => shape.orig)
    const custom = quiet ? new Map<Key, string>() : (commentHighlights({ mentions: allMentions(sources), circled, focused }) as Map<Key, string>)
    cgRef.current?.set({ highlight: { custom } })
  }, [sources, focused, drawing, quiet])

  return (
    <div className="flex flex-col items-center w-full h-full">
      <div ref={boardRef} className="w-full h-full mx-auto" />
    </div>
  )
}
