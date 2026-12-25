'use client'

import { useCallback, useMemo } from 'react'
import type { AssistantArrow } from '@chess-openings/domain'
import type { Square } from '@/lib/board/squares'
import { pathTo } from '@/lib/lesson-steps'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useGameStore } from '@/store/GameStore'
import { AskAssistant } from './AskAssistant'

// The assistant of the course on the board of a lesson. Away while the line is asked from memory:
// the answer could tell the move.
export function LessonAssistant() {
  const exerciseId = useGameStore((s) => s.exerciseId)
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const nodeId = useGameStore((s) => s.currentNodeId)
  const asked = useGameStore((s) => (s.card || s.step === 'recall') && s.status !== 'completed')
  const moves = useMemo(() => pathTo(exerciseMoves, nodeId), [exerciseMoves, nodeId])
  const draw = useCommentSquares((s) => s.draw)
  const onArrow = useCallback((arrow: AssistantArrow | null) => draw(arrow && [{ from: arrow.from as Square, to: arrow.to as Square, ink: 'green' }]), [draw])

  return exerciseId && !asked ? <AskAssistant exerciseId={exerciseId} moves={moves} onArrow={onArrow} /> : null
}
