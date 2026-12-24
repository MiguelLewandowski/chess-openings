'use client'

import { useGameStore } from '@/store/GameStore'
import { useEffect, useMemo, useRef } from 'react'

import { Chessground } from 'chessground'
import { Api } from 'chessground/api'
import { ChessWrapper } from '@/lib/chess'
import { circledSquares, hintShapes, toBoardShapes, withoutPlayableArrows } from '@/lib/board-shapes'
import { commentHighlights } from '@/lib/comment-squares'
import { lastMoveSquares } from '@/lib/last-move'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { allMentions, useCommentSquares } from '@/store/CommentSquaresStore'
import type { Key } from 'chessground/types'
import { useMoveSounds } from '@/hooks/useMoveSounds'

export default function Board() {
  const { fen, status, mode, guided, playerColor, currentNodeId, exerciseMoves, initialFen, hintLevel } = useGameStore()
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
    // In the demonstration the student only watches and the pieces move through the controls,
    // unless it is guided: then the student plays the line's move, drawn as an arrow.
    const canMove = (mode === 'practice' || guided) && color === playerColor && (status === 'idle' || status === 'error')
    const currentMove = exerciseMoves.find((m) => m.id === currentNodeId)
    const nextMove = exerciseMoves.find((m) => m.parentId === currentNodeId)
    const followsArrow = mode === 'watch' && guided && canMove && !nextMove?.isOpponentResponse
    const markers = toBoardShapes(currentMove?.visualMarkers)

    cgRef.current.set({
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
        autoShapes: followsArrow
          ? [...withoutPlayableArrows(markers, fen), ...hintShapes(fen, nextMove?.san, 2)]
          : [...markers, ...hintShapes(fen, nextMove?.san, hintLevel)],
      },
    })
  }, [fen, status, mode, guided, playerColor, currentNodeId, exerciseMoves, initialFen, hintLevel])

  // The squares the comment on screen cites, framed; the one pointed at in the text, stronger.
  // The author's circles ([%csl]) already mark theirs.
  const sources = useCommentSquares((s) => s.sources)
  const focused = useCommentSquares((s) => s.focused?.squares ?? null)
  const circled = useMemo(
    () => circledSquares(exerciseMoves.find((m) => m.id === currentNodeId)?.visualMarkers),
    [exerciseMoves, currentNodeId],
  )
  useEffect(() => {
    const custom = commentHighlights({ mentions: allMentions(sources), circled, focused }) as Map<Key, string>
    cgRef.current?.set({ highlight: { custom } })
  }, [sources, focused, circled])

  return (
    <div className="flex flex-col items-center w-full h-full">
      <div ref={boardRef} className="w-full h-full mx-auto" />
    </div>
  )
}
