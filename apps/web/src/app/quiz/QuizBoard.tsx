'use client'

import { useEffect, useRef } from 'react'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import type { DrawShape } from 'chessground/draw'
import { ChessWrapper } from '@/lib/chess'
import { moveSoundKind } from '@/lib/move-sound'
import { sounds } from '@/lib/sound'

interface Arrow {
  from: string
  to: string
}

// The quiz board: only the quiz's own moves can be dragged (the list beside it does the same by
// click or keyboard). Before the answer, a faint arrow for each option; after it, the master's
// move in green and the player's, if different, in grey.
const BRUSHES = {
  // chessground's own four, which its type requires.
  green: { key: 'g', color: '#15781B', opacity: 1, lineWidth: 10 },
  red: { key: 'r', color: '#882020', opacity: 1, lineWidth: 10 },
  blue: { key: 'b', color: '#003088', opacity: 1, lineWidth: 10 },
  yellow: { key: 'y', color: '#e68f00', opacity: 1, lineWidth: 10 },
  option: { key: 'option', color: '#62666f', opacity: 0.32, lineWidth: 9 },
  yours: { key: 'yours', color: '#4a4d55', opacity: 0.7, lineWidth: 10 },
  master: { key: 'master', color: '#0f8460', opacity: 0.92, lineWidth: 11 },
}

export function QuizBoard({
  fen,
  orientation,
  options,
  chosen,
  master,
  label,
  onMove,
}: {
  fen: string
  orientation: 'white' | 'black'
  options: Arrow[]
  chosen: Arrow | null
  master: Arrow | null
  label: string
  onMove: (from: string, to: string) => void
}) {
  const boardRef = useRef<HTMLDivElement>(null)
  const cgRef = useRef<Api | null>(null)
  const onMoveRef = useRef(onMove)
  const fenRef = useRef(fen)

  useEffect(() => {
    onMoveRef.current = onMove
    fenRef.current = fen
  }, [onMove, fen])

  useEffect(() => {
    if (!boardRef.current) return
    cgRef.current = Chessground(boardRef.current, {
      coordinates: true,
      premovable: { enabled: false },
      drawable: { enabled: false, visible: true, brushes: BRUSHES },
      events: { move: (from, to) => onMoveRef.current(from, to) },
    })
    return () => {
      cgRef.current?.destroy()
      cgRef.current = null
    }
  }, [])

  // Choosing a move, on the board or in the list, is playing it: the quiz keeps its position (the
  // answer is drawn as arrows), so the knock comes from the chosen move.
  const chosenFrom = chosen?.from
  const chosenTo = chosen?.to
  useEffect(() => {
    if (!chosenFrom || !chosenTo) return
    const played = ChessWrapper.playMove(fenRef.current, { from: chosenFrom, to: chosenTo, promotion: 'q' })
    if (played) sounds.move(moveSoundKind(played.moveDetails))
  }, [chosenFrom, chosenTo])

  useEffect(() => {
    if (!cgRef.current) return
    const answered = chosen !== null
    const dests = new Map<Key, Key[]>()
    if (!answered) {
      for (const o of options) dests.set(o.from as Key, [...(dests.get(o.from as Key) ?? []), o.to as Key])
    }
    const turnColor = fen.split(' ')[1] === 'b' ? 'black' : 'white'
    const shapes: DrawShape[] = answered
      ? [
          ...(chosen && master && (chosen.from !== master.from || chosen.to !== master.to)
            ? [{ orig: chosen.from as Key, dest: chosen.to as Key, brush: 'yours' }]
            : []),
          ...(master ? [{ orig: master.from as Key, dest: master.to as Key, brush: 'master' }] : []),
        ]
      : options.map((o) => ({ orig: o.from as Key, dest: o.to as Key, brush: 'option' }))

    // A dragged piece stays where it was dropped only until the answer redraws the position.
    cgRef.current.set({
      fen,
      orientation,
      turnColor,
      lastMove: undefined,
      movable: { free: false, color: answered ? undefined : turnColor, dests, showDests: true },
      drawable: { autoShapes: shapes },
    })
  }, [fen, orientation, options, chosen, master])

  return (
    <div role="img" aria-label={label} className="rounded-[12px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
      <div className="relative aspect-square w-full overflow-hidden rounded-[7px]">
        {/* Inline, not a utility class: chessground's unlayered .cg-wrap rule (position: relative)
            would win over Tailwind's layered "absolute". */}
        <div ref={boardRef} style={{ position: 'absolute', inset: 0 }} aria-hidden />
      </div>
    </div>
  )
}
