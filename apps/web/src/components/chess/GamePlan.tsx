'use client'

import { Fragment } from 'react'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { stepWords, type PlanStep } from '@/lib/game-plan'

// The plan of the line the game started from, at the head of the panel. It says when it holds: followed
// blindly, a plan loses to the first capture. A step already played is struck out.
export function GamePlan({ steps, className }: { steps: PlanStep[]; className?: string }) {
  const { t, locale } = useI18n()
  const words = t.chess.sparring.game.plan
  return (
    <p className={cn('text-ink-900', className)}>
      <b className="font-semibold">{words.yours}</b>{' '}
      {steps.map(({ san, done }, i) => (
        <Fragment key={san}>
          {i > 0 && ', '}
          {done ? <s className="text-ink-500">{stepWords(san, words, locale)}</s> : stepWords(san, words, locale)}
        </Fragment>
      ))}
      .
    </p>
  )
}
