'use client'

import { ChevronRight } from 'lucide-react'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { walkPath } from '@chess-openings/domain'
import { findNode } from '@/lib/lesson-steps'
import { moveNumber } from '@/lib/memory-page'
import { odds } from '@/lib/odds'
import { toOffer, useGameStore } from '@/store/GameStore'
import { LessonSheet, type LessonPlace } from './LessonSheet'

// Another reply the other side has, and how often it comes; or, after memory, the question that got
// away. The board stays where the line ended until the student says whether to see it.
export function LessonOffer({ place, onDecline }: { place: LessonPlace; onDecline: () => void }) {
  const { exerciseMoves, playerColor, todo, playNextMove } = useGameStore()
  const offered = useGameStore(toOffer)
  const { t } = useI18n()
  const m = t.play.offer
  const label = useMoveLabel()
  const missed = offered && 'ask' in offered ? findNode(exerciseMoves, offered.ask) : undefined
  const reply = offered && 'path' in offered ? walkPath(exerciseMoves, offered.path)[offered.reply - 1] : undefined
  const often = odds(reply?.share)

  return (
    <LessonSheet
      place={place}
      page="offer"
      foot={
        <>
          <button type="button" className="ls-button" data-onward data-go onClick={playNextMove}>
            {missed ? m.tryIt : m.yes}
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
      <div key={(missed ?? reply)?.id} className="ls-enter" role="status">
        {reply && todo && <p className="ls-kicker">{m.fresh}</p>}
        <h2 className="ls-question">
          {missed ? format(m.missed, { n: moveNumber(missed) }) : reply && format(playerColor === 'white' ? m.black : m.white, { move: label(reply) })}
        </h2>
        {often && <p className="ls-aside">{format(often.k === 1 ? m.oddsOne : m.oddsMany, often)}</p>}
      </div>
    </LessonSheet>
  )
}
