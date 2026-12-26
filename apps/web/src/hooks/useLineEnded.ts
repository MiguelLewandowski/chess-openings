import { useEffect } from 'react'
import { useGameStore } from '@/store/GameStore'
import { LINE_END_MS } from '@/lib/timing'

// The last move from memory lands on the board before the page turns: to what the lesson still offers,
// or to its end, which is what this tells. A card has no such page.
export function useLineEnded(): boolean {
  const completed = useGameStore((s) => s.step === 'recall' && s.status === 'completed' && !s.card)
  const turned = useGameStore((s) => s.todo !== null)
  const endLine = useGameStore((s) => s.endLine)
  const away = useGameStore((s) => s.back !== null)
  const waiting = completed && !turned && !away
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(endLine, LINE_END_MS)
    return () => clearTimeout(timer)
  }, [waiting, endLine])
  return completed && turned
}
