import { useEffect } from 'react'
import { useGameStore } from '@/store/GameStore'
import { FIRST_REPLY_MS, OPPONENT_THINK_MS, SILENT_REPLY_MS } from '@/lib/timing'

// Commits the opponent's reply after the think-delay whenever the session enters
// the "thinking" phase. Mount once per board screen so the store stays free of
// timers (and synchronously testable).
export function useOpponentReveal() {
  const status = useGameStore((s) => s.status)
  const commitOpponentMove = useGameStore((s) => s.commitOpponentMove)

  useEffect(() => {
    if (status !== 'thinking') return
    const { mode, currentNodeId } = useGameStore.getState()
    const pause = mode === 'practice' ? OPPONENT_THINK_MS : currentNodeId ? SILENT_REPLY_MS : FIRST_REPLY_MS
    const timer = setTimeout(commitOpponentMove, pause)
    return () => clearTimeout(timer)
  }, [status, commitOpponentMove])
}
