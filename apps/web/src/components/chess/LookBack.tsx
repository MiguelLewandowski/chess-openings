'use client'

import { ChevronRight } from 'lucide-react'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useI18n } from '@/i18n/client'
import { coachLine } from '@/lib/coach-message'
import { lastMoveSquares } from '@/lib/last-move'
import { findNode } from '@/lib/lesson-steps'
import { around, saidAgain } from '@/lib/look-back'
import { useGameStore } from '@/store/GameStore'
import type { LessonPlace } from './LessonSheet'
import { LookBackSheet } from './LookBackSheet'
import { MoveSource } from './MoveSource'
import { PlayedMove, Voice } from './PlayAlong'

// A move of the line already played: the move, what was said of it and, on the board, its position
// (see useBoardView). Nothing of the run changes. Fetched after the page (see LessonFrame).
export function LookBack({ place, onReturn }: { place: LessonPlace; onReturn: () => void }) {
  const { t } = useI18n()
  const m = t.play.lookBack
  const label = useMoveLabel()
  const run = useGameStore()
  const { back, exerciseMoves, initialFen, lookBack } = run
  const move = back && findNode(exerciseMoves, back.nodeId)
  if (!move) return null
  const { before, after } = around(exerciseMoves, back)
  const { said, cut, held } = saidAgain(run, move, back.whole)
  const to = (nodeId: string) => lookBack({ ...back, nodeId, whole: false })
  const waits = held && m.held[held]
  return (
    <LookBackSheet
      place={place}
      page={move.id}
      spoken={[`${label(move)}.`, said ?? waits].filter(Boolean).join(' ')}
      onBefore={before && (() => to(before.id))}
      onAfter={after ? () => to(after.id) : onReturn}
      onReturn={onReturn}
    >
      <div key={move.id}>
        <PlayedMove move={move} squares={lastMoveSquares(exerciseMoves, move.id, initialFen)} />
        {said && <Voice line={coachLine.text(said)} />}
        {waits && <p className="ls-aside">{waits}</p>}
        {!held && <MoveSource source={move.coachInsights?.source} />}
      </div>
      {cut && (
        <button type="button" className="ls-more" aria-expanded={back.whole} onClick={() => lookBack({ ...back, whole: !back.whole })}>
          <ChevronRight aria-hidden />
          {back.whole ? t.play.along.less : t.play.along.more}
        </button>
      )}
    </LookBackSheet>
  )
}
