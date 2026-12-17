'use client'

import { useEffect } from 'react'
import { useGameStore } from '@/store/GameStore'
import { sounds } from '@/lib/sound'
import { practiceFinishSound } from '@/lib/sound-cues'

// Plays the practice sounds from what the store records: a note per right move (higher with the
// combo), a low one for a move off the line, a chord when the line is done (a marimba run when
// the student's last move mates). Watching the
// demonstration is silent. Sounds are a side effect of the screen, so they stay out of the store.
export function usePracticeSounds() {
  useEffect(
    () =>
      useGameStore.subscribe((next, prev) => {
        if (next.mode !== 'practice' || next.exerciseId !== prev.exerciseId) return
        if (next.mistakes > prev.mistakes) {
          sounds.wrong()
          return
        }
        if (next.currentNodeId === prev.currentNodeId || next.currentNodeId === null) return
        const node = next.exerciseMoves.find((m) => m.id === next.currentNodeId)
        // One step down the line from where the board was: a move just played, not a restored
        // run jumping to its end.
        if (!node || node.parentId !== prev.currentNodeId) return
        if (!node.isOpponentResponse) sounds.correct(Math.max(1, next.combo))
        // The student's own mate gets the stronger reward; any other end, the usual chord.
        if (next.status === 'completed') window.setTimeout(sounds[practiceFinishSound(node)], 160)
      }),
    [],
  )
}
