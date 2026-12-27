import { useEffect } from 'react'
import { useGameStore } from '@/store/GameStore'
import { mainLine } from '@/lib/lesson-reader'
import { knownMoveMs } from '@/lib/lesson-steps'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { FIRST_REPLY_MS, OPPONENT_THINK_MS, RECALL_INTRO_MS, RECALL_REPLY_MS, REWIND_MAX_MS, REWIND_MS, SILENT_REPLY_MS } from '@/lib/timing'

// Commits the opponent's reply after the think-delay whenever the session enters
// the "thinking" phase. Mount once per board screen so the store stays free of
// timers (and synchronously testable).
export function useOpponentReveal() {
  const status = useGameStore((s) => s.status)
  // In a known start, and going back to another reply, the board stays "thinking" from one move to the next.
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  // Whoever is looking at an earlier move sees the reply when they come back.
  const away = useGameStore((s) => s.back !== null)
  const commitOpponentMove = useGameStore((s) => s.commitOpponentMove)

  useEffect(() => {
    if (status !== 'thinking' || away) return
    const { step, startNodeId, exerciseMoves, coached, rewind } = useGameStore.getState()
    const pause =
      rewind ? (prefersReducedMotion() ? 0 : Math.min(REWIND_MS, REWIND_MAX_MS / rewind.count))
      : step === 'recall' && !coached ? OPPONENT_THINK_MS
      : step === 'recall' ? (currentNodeId === startNodeId ? RECALL_INTRO_MS : RECALL_REPLY_MS)
      : step === 'known' ? knownMoveMs(mainLine(exerciseMoves).findIndex((move) => move.id === startNodeId) + 1)
      : currentNodeId === startNodeId ? FIRST_REPLY_MS
      : SILENT_REPLY_MS
    const timer = setTimeout(commitOpponentMove, pause)
    return () => clearTimeout(timer)
  }, [status, currentNodeId, away, commitOpponentMove])
}
