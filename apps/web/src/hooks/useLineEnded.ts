import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/GameStore'
import { LINE_END_MS } from '@/lib/timing'

// The last move from memory lands on the board before the page turns to the lesson's end. Back from the
// training there is no move to wait for; a card has no such page.
export function useLineEnded(): boolean {
  const completed = useGameStore((s) => s.step === 'recall' && s.status === 'completed' && !s.card)
  const trained = useGameStore((s) => s.trained)
  const [ended, setEnded] = useState(completed)
  useEffect(() => {
    const timer = setTimeout(() => setEnded(completed), completed ? LINE_END_MS : 0)
    return () => clearTimeout(timer)
  }, [completed])
  return completed && (ended || trained)
}
