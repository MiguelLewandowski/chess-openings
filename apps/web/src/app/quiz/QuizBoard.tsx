'use client'

import { useEffect, useEffectEvent } from 'react'
import { ChessBoard } from '@/components/chess/board/ChessBoard'
import type { Drawing } from '@/lib/board/drawing'
import type { Square } from '@/lib/board/squares'
import { ChessWrapper } from '@/lib/chess'
import { moveSoundKind } from '@/lib/move-sound'
import { sounds } from '@/lib/sound'

interface Arrow {
  from: string
  to: string
}

const draw = ({ from, to }: Arrow, ink: string): Drawing<string> => ({ from: from as Square, to: to as Square, ink })

// The quiz board: only the quiz's own moves can be played (the list beside it does the same).
// Before the answer, a faint arrow for each option; after it, the master's move in green and the
// player's, if different, in grey.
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
  // Choosing a move, on the board or in the list, is playing it: the quiz keeps its position (the
  // answer is drawn as arrows), so the knock comes from the chosen move.
  const knock = useEffectEvent((from: string, to: string) => {
    const played = ChessWrapper.playMove(fen, { from, to, promotion: 'q' })
    if (played) sounds.move(moveSoundKind(played.moveDetails))
  })
  const chosenFrom = chosen?.from
  const chosenTo = chosen?.to
  useEffect(() => {
    if (chosenFrom && chosenTo) knock(chosenFrom, chosenTo)
  }, [chosenFrom, chosenTo])

  const moves = new Map<Square, Square[]>()
  if (!chosen) for (const { from, to } of options as { from: Square; to: Square }[]) moves.set(from, [...(moves.get(from) ?? []), to])

  const missed = chosen && master && (chosen.from !== master.from || chosen.to !== master.to)
  const drawings = chosen ? [...(missed ? [draw(chosen, 'yours')] : []), ...(master ? [draw(master, 'green')] : [])] : options.map((option) => draw(option, 'option'))

  return (
    <div className="rounded-[12px] bg-(--board-frame) p-1 sm:p-1.5 shadow-(--shadow-board)">
      <div className="aspect-square w-full overflow-hidden rounded-[7px]">
        <ChessBoard fen={fen} side={orientation} moves={moves} onMove={onMove} drawings={drawings} label={label} />
      </div>
    </div>
  )
}
