'use client'

import { useEffect, useRef } from 'react'
import { soundForPositionChange, type SideColor } from '@/lib/move-sound'
import { sounds } from '@/lib/sound'

// A wooden knock whenever the board goes one move forward: the student's move, the other side's
// reply, a step through the demonstration. Loading a new position, going back or jumping several
// moves is silent. `player` is the side the student plays; the other side's moves sound a touch
// lower and farther.
export function useMoveSounds(fen: string, player: SideColor) {
  const previous = useRef<string | null>(null)
  useEffect(() => {
    const change = soundForPositionChange(previous.current, fen)
    previous.current = fen
    if (change) sounds.move(change.kind, { opponent: change.color !== player })
  }, [fen, player])
}
