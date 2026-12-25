import { useEffect, useState } from 'react'
import { useGameStore } from '@/store/GameStore'
import { LINE_END_MS } from '@/lib/timing'

// The last move from memory lands on the board before the page turns to the lesson's end.
export function useLineEnded(): boolean {
  const completed = useGameStore((s) => s.step === 'recall' && s.status === 'completed')
  const [ended, setEnded] = useState(completed)
  useEffect(() => {
    const timer = setTimeout(() => setEnded(completed), completed ? LINE_END_MS : 0)
    return () => clearTimeout(timer)
  }, [completed])
  return completed && ended
}
