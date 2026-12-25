'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { LessonNext } from '@chess-openings/domain'
import { useMoveLabel } from '@/hooks/useMoveLabel'
import { useI18n } from '@/i18n/client'
import { planArrows } from '@/lib/board-shapes'
import { coachLine } from '@/lib/coach-message'
import { castleSide } from '@/lib/lesson-closing'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useGameStore } from '@/store/GameStore'
import { GlossaryText } from './GlossaryText'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { bareLabel } from './MemorySheet'
import { Otherwise } from './Otherwise'
import { Voice } from './PlayAlong'
import { PlayFromHere } from './PlayFromHere'

// The author writes these pieces between bars, without the full stop.
const closed = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`)

// What to do once the line is over: what the student has, and the next moves, numbered on the page and
// on the board, which stays where the line ended. After a mate there is no next move: the page says
// what to do in a game where the mate never comes.
export function PlanSheet({ place, next, onwardLabel, onBack, onOnward }: { place: LessonPlace; next: LessonNext; onwardLabel: string; onBack: () => void; onOnward: () => void }) {
  const { t } = useI18n()
  const m = t.play.next
  const mate = next.steps.length === 0
  const fen = useGameStore((s) => s.fen)
  const label = useMoveLabel()
  const draw = useCommentSquares((s) => s.draw)
  useEffect(() => {
    draw(planArrows(next.steps))
    return () => draw(null)
  }, [draw, next])

  // The button that opened this page is gone with the one before.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])

  return (
    <LessonSheet
      place={place}
      page="plan"
      foot={
        <>
          <button type="button" className="ls-button" data-square data-back onClick={onBack} aria-label={t.play.along.back}>
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" className="ls-button" data-onward data-go onClick={onOnward}>
            {onwardLabel}
            <ChevronRight aria-hidden />
          </button>
          {!mate && (
            <div className="ls-second">
              <PlayFromHere className="ls-link" after={next.reply}>
                {m.play}
              </PlayFromHere>
            </div>
          )}
        </>
      }
    >
      <section className="ls-plan ls-enter" aria-labelledby="lesson-plan">
        <h2 id="lesson-plan" ref={heading} tabIndex={-1} className="ls-title">
          {m.title}
        </h2>
        <Voice line={coachLine.text(closed(next.sentence))} />
        {mate ? (
          next.otherwise && <Otherwise text={next.otherwise} />
        ) : (
          <>
            <p className="ls-aside">{m.first}</p>
            <ol>
              {next.steps.map(({ san, why }, index) => {
                const castle = castleSide(san)
                return (
                  <li key={san}>
                    <span aria-hidden>{index + 1}</span>
                    <p>
                      <b>{castle ? m[castle] : bareLabel(label({ san, fen }))}</b>: <GlossaryText text={closed(why)} />
                    </p>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </section>
    </LessonSheet>
  )
}
