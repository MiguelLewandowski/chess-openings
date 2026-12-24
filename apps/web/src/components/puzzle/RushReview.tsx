'use client'

import { useEffect, useRef, useState } from 'react'
import type { PuzzleCard } from '@chess-openings/domain'
import { useGameStore } from '@/store/GameStore'
import { buttonClasses } from '@/components/ui'
import { KeyboardMove } from '@/components/chess/KeyboardMove'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { PuzzleCredit, PuzzleStage } from './PuzzleStage'
import { HintButton } from './PuzzleTrainer'

// The puzzles a quick run got wrong, one by one and with no clock. Nothing is recorded: the run
// is already closed and these are for seeing the right move. It is drawn by PuzzleRush, whose hooks
// go on playing the opponent's replies and the sounds.
export function RushReview({ cards, onEnd }: { cards: PuzzleCard[]; onEnd: () => void }) {
  const { t } = useI18n()
  const r = t.puzzle.rushPlay
  const [index, setIndex] = useState(0)
  const card = cards[index]
  const setupExercise = useGameStore((s) => s.setupExercise)
  const status = useGameStore((s) => s.status)
  const mistakes = useGameStore((s) => s.mistakes)
  const onBoard = useGameStore((s) => s.exerciseId) === `review:${card.id}`
  const nextButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    setupExercise(card.fen, card.moves, { exerciseId: `review:${card.id}`, playerColor: card.playerColor, autoPlayFirst: true })
  }, [card, setupExercise])

  const done = onBoard && status === 'completed'
  const last = index === cards.length - 1
  useEffect(() => {
    if (done) nextButton.current?.focus({ preventScroll: true })
  }, [done])

  return (
    <PuzzleStage>
      <p className="text-[17px] font-semibold text-ink-600">{format(r.reviewing, { current: index + 1, total: cards.length })}</p>
      <p aria-live="polite" className={cn('mt-4 min-h-8 font-display text-[22px]', done ? 'text-accent' : mistakes > 0 && onBoard ? 'text-margin-ink' : 'text-ink-900')}>
        {done ? r.reviewRight : mistakes > 0 && onBoard ? r.reviewWrong : t.puzzle.trainer.playAs[card.playerColor]}
      </p>
      {done ? (
        <button ref={nextButton} type="button" onClick={() => (last ? onEnd() : setIndex(index + 1))} className={buttonClasses({ size: 'lg', className: 'mt-6 w-full' })}>
          {last ? r.reviewEnd : r.reviewNext}
        </button>
      ) : (
        <HintButton disabled={!onBoard} />
      )}
      {!done && <KeyboardMove />}
      <PuzzleCredit />
    </PuzzleStage>
  )
}
