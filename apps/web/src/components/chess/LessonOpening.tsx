'use client'

import Link from 'next/link'
import { useEffect, useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { useNarration } from '@/hooks/useNarration'
import { format } from '@/i18n/format'
import { useI18n } from '@/i18n/client'
import { coachLine } from '@/lib/coach-message'
import { promisedSquare, promiseShapes } from '@/lib/lesson-promise'
import { mainLine } from '@/lib/lesson-reader'
import { useCommentSquares } from '@/store/CommentSquaresStore'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { GlossaryText } from './GlossaryText'
import { LessonSheet, type LessonPlace } from './LessonSheet'
import { useMoveLabel } from '@/hooks/useMoveLabel'

export interface LessonOpeningCopy {
  // What the header says before the lesson has begun: where its arrow leads.
  from: string
  // The lesson in one sentence; null for one without a promise or a plan.
  promise: string | null
  // Already practised, and not due yet: memory comes first.
  again: boolean
  // Practised, but the line is not the one it was: it is shown again, and there is no line to know.
  changed?: boolean
  // Played once: there is no memory to go to.
  once?: boolean
  // For whoever does not need this lesson: straight to the next one.
  skip?: LessonSkip | null
}

export interface LessonSkip {
  href: string
  label: string
}

// The lesson opens by its end: the position the line reaches, one sentence about it and one button.
export function LessonOpening({ place, opening, line, applied, onRecall }: { place: LessonPlace; opening: LessonOpeningCopy; line: ExerciseMove[]; applied: boolean; onRecall: () => void }) {
  const { t } = useI18n()
  const m = t.play.open
  const begin = useGameStore((s) => s.playNextMove)
  const draw = useCommentSquares((s) => s.draw)
  const { promise, changed, once = false, skip } = opening
  const again = opening.again && !once
  const shapes = useMemo(() => (promise ? promiseShapes(line, promise) : []), [line, promise])
  useEffect(() => {
    draw(shapes)
    return () => draw(null)
  }, [draw, shapes])

  return (
    <LessonSheet
      place={place}
      from={opening.from}
      page="open"
      foot={
        <>
          <button type="button" className="ls-button" data-onward data-go onClick={again ? onRecall : begin}>
            {!again ? m.start : applied ? t.play.along.apply : m.again}
            <ChevronRight aria-hidden />
          </button>
          {skip && (
            <div className="ls-second">
              <Link href={skip.href} className="ls-link" data-soft>
                {skip.label}
              </Link>
            </div>
          )}
          {!changed && !once && (
            <div className="ls-second">
              <button type="button" className="ls-link" data-soft onClick={again ? begin : onRecall}>
                {again ? m.rewatch : m.known}
              </button>
            </div>
          )}
        </>
      }
    >
      <p className="ls-kicker ls-enter">{m.kicker}</p>
      <h1 className="ls-title ls-enter">{place.title}</h1>
      {promise && <Promised promise={promise} />}
      {changed && <p className="ls-voice ls-enter mt-3">{m.changed}</p>}
    </LessonSheet>
  )
}

// The start of the line the student practised in another lesson, played by itself.
export function KnownStart({ place }: { place: LessonPlace }) {
  const { t } = useI18n()
  const label = useMoveLabel()
  const skip = useGameStore((s) => s.playNextMove)
  const next = useGameStore((s) => {
    const line = mainLine(s.exerciseMoves)
    return line[line.findIndex((move) => move.id === s.startNodeId) + 1]
  })
  return (
    <LessonSheet
      place={place}
      page="known"
      foot={
        <button type="button" className="ls-button" data-onward onClick={skip}>
          {format(t.play.start.skip, { n: next ? Number.parseInt(label(next), 10) : '' })}
        </button>
      }
    >
      <p className="ls-voice ls-enter" role="status">
        {t.play.start.said}
      </p>
    </LessonSheet>
  )
}

// The sentence, with the square it is about circled by hand.
function Promised({ promise }: { promise: string }) {
  const { text, language } = useNarration(coachLine.text(promise))
  const square = promisedSquare(text)
  return (
    <p className="ls-voice ls-enter">
      {square ? (
        <>
          <GlossaryText text={text.slice(0, square.start)} language={language} />
          <span className="ls-idea">
            {text.slice(square.start, square.end)}
            <svg viewBox="0 0 78 30" preserveAspectRatio="none" aria-hidden>
              <path d="M12 22C1 16 4 6 26 3.4 48 1 74 4 74.6 14 75 24 50 28.4 30 27.4 14 26.6 3 22 5.4 14 7 8.6 16 5 27 3.6" />
            </svg>
          </span>
          <GlossaryText text={text.slice(square.end)} language={language} />
        </>
      ) : (
        <GlossaryText text={text} language={language} />
      )}
    </p>
  )
}
