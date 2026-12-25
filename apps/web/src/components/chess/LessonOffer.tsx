'use client'

import { ChevronRight } from 'lucide-react'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { deviationOf } from '@/lib/lesson-steps'
import { odds } from '@/lib/odds'
import { toOffer, useGameStore } from '@/store/GameStore'
import { LessonSheet, type LessonPlace } from './LessonSheet'

// Another reply the other side has, and how often it comes. The board stays where the line ended
// until the student says whether to see it.
export function LessonOffer({ place, onDecline }: { place: LessonPlace; onDecline: () => void }) {
  const { exerciseMoves, playerColor, playNextMove } = useGameStore()
  const path = useGameStore(toOffer)
  const { t } = useI18n()
  const m = t.play.offer
  const label = useMoveLabel()
  const reply = path ? deviationOf(exerciseMoves, path) : undefined
  const often = odds(reply?.share)

  return (
    <LessonSheet
      place={place}
      page="offer"
      foot={
        <>
          <button type="button" className="ls-button" data-onward data-go onClick={playNextMove}>
            {m.yes}
            <ChevronRight aria-hidden />
          </button>
          <div className="ls-second">
            <button type="button" className="ls-link" data-soft onClick={onDecline}>
              {m.no}
            </button>
          </div>
        </>
      }
    >
      <div className="ls-enter" role="status">
        <h2 className="ls-question">{reply && format(playerColor === 'white' ? m.black : m.white, { move: label(reply) })}</h2>
        {often && <p className="ls-aside">{format(often.k === 1 ? m.oddsOne : m.oddsMany, often)}</p>}
      </div>
    </LessonSheet>
  )
}
