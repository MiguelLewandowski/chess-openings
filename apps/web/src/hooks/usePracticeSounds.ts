'use client'

import { useEffect } from 'react'
import { useGameStore } from '@/store/GameStore'
import { sounds } from '@/lib/sound'
import { practiceSound } from '@/lib/sound-cues'

// Plays the practice sounds from what the store records (which one, in practiceSound). Sounds are
// a side effect of the screen, so they stay out of the store.
export function usePracticeSounds() {
  useEffect(
    () =>
      useGameStore.subscribe((next, prev) => {
        const cue = practiceSound(next, prev)
        if (!cue) return
        if (cue.answer === 'wrong') sounds.wrong()
        if (cue.answer === 'correct') sounds.correct(cue.combo)
        if (cue.finish) window.setTimeout(sounds[cue.finish], 160)
      }),
    [],
  )
}
