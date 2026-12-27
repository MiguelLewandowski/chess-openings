'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { isRefuted, useGameStore } from '@/store/GameStore'
import { allMentions, useCommentSquares } from '@/store/CommentSquaresStore'
import { useBoardView } from '@/hooks/useBoardView'
import { useMoveSounds } from '@/hooks/useMoveSounds'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { commentHighlights } from '@/lib/comment-squares'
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
// `atRest`: the pieces wait on their first squares while no exercise is open.
export default function Board({ atRest = false }: { atRest?: boolean }) {
  const playerColor = useGameStore((s) => s.playerColor)
  const loaded = useGameStore((s) => s.exerciseMoves.length > 0)
  const { fen, lastMove, shapes, open, told } = useBoardView()
  const drawing = useCommentSquares((s) => s.drawing)
  const [tried, setTried] = useState<Refused | null>(null)
  const pause = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(pause.current), [])
  useMoveSounds(fen, playerColor)

  const refused = tried?.in === fen ? tried : null
  const canMove = open && !refused
  const moves = useMemo(() => (canMove ? ChessWrapper.getLegalMovesMap(fen) : undefined), [canMove, fen])

  // The squares the comment on screen cites, framed; the one pointed at in the text, stronger.
  // A circle drawn for the sentence already marks its square.
  const sources = useCommentSquares((s) => s.sources)
  const focused = useCommentSquares((s) => s.focused?.squares ?? null)
  // What the page waiting underneath cites is not about the move being looked at.
  const away = useGameStore((s) => s.back !== null)
  const quiet = away || (told && drawing === null)
  const marks = useMemo(() => {
    if (quiet) return undefined
    const circled = (drawing ?? []).filter((drawn) => !drawn.to).map((drawn) => drawn.from)
    return commentHighlights({ mentions: allMentions(sources), circled, focused })
  }, [quiet, drawing, sources, focused])

  function play(from: Square, to: Square) {
    if (useGameStore.getState().handlePlayerMove(from, to)) return
    const after = useGameStore.getState()
    // The board itself shows why: the piece stays and the other side answers.
    if (isRefuted(after)) return
    const { coached, comment } = after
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
      {!loaded && atRest && <ChessBoard fen={ChessWrapper.STARTING_FEN} side="white" />}
      {/* Until the script opens an exercise there is no position to show. */}
      {loaded && (
        <ChessBoard
          fen={refused?.fen ?? fen}
          side={playerColor}
          moves={moves}
          onMove={play}
          lastMove={refused?.move ?? lastMove}
          drawings={shapes}
          marks={marks}
          drawable
        />
      )}
    </div>
  )
}
