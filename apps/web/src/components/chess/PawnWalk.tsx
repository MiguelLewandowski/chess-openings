'use client'

import { useEffect, useState } from 'react'
import { isQueen, studyDaysBetween, type ExerciseCompletion } from '@chess-openings/domain'
import type { EngravedSide } from '@/components/ui'
import { FILE_ROWS } from '@/components/ui/PawnFile'
import { PrintedBoard, landingTimes } from '@/components/ui/PrintedBoard'
import { useI18n } from '@/i18n/client'
import { pawnDates, pawnLabel } from '@/lib/pawn'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { formatStudyDate } from '@/lib/study-date'
import { sounds } from '@/lib/sound'

const SQUARE = 33

// The end of a lesson told by its pawn: it walks up its file to the square this run earned, and
// beside each square ahead is the day it can get there. What it did is said in words by the page.
// `side` is the colour the student plays in the lesson. Without a result (the server has not
// answered yet, or could not be reached) the pawn's room is kept and nothing is claimed.
// `still`: it already walked, and stands where it arrived.
export function PawnWalk({ completion, side, still = false }: { completion: ExerciseCompletion | null; side: EngravedSide; still?: boolean }) {
  const { t, locale } = useI18n()
  const pawn = completion?.pawn
  if (!pawn) return <div className="ls-file" aria-busy={completion === null} />

  const now = new Date()
  const ahead = pawnDates(completion)
  const written = [{ rank: pawn.to, text: t.pawn.when.today, here: true }, ...ahead.map(({ rank, date }) => {
    const days = studyDaysBetween(now, date)
    const text = days > 1 ? formatStudyDate(locale, date, { day: 'numeric', month: 'short' }).replace(/ de |\./g, (part) => (part === '.' ? '' : ' ')) : days === 1 ? t.pawn.when.tomorrow : t.pawn.when.today
    return { rank, text, here: false }
  })]

  return (
    <div data-pawn-walk className="ls-file">
      <div role="img" aria-label={pawnLabel(t.pawn, locale, pawn.to)}>
        <PrintedBoard files={[{ key: 'file', rank: pawn.to, lit: ahead[0]?.rank ?? null, from: still ? pawn.to : pawn.from }]} side={side} square={SQUARE} path goal />
      </div>
      {/* The day the line comes back is said below; the days after it are a forecast. */}
      <ol aria-hidden style={{ gridTemplateRows: FILE_ROWS }}>
        {written.map(({ rank, text, here }) => (
          <li key={rank} style={{ gridRow: 10 - rank }} data-here={here || undefined}>
            {text}
          </li>
        ))}
      </ol>
    </div>
  )
}

// A tap of wood for each square the pawn walks, then the chord that closes the lesson, or the queen's.
// Answers whether it has arrived: a queen is only named once she stands there.
export function usePawnLanding(completion: ExerciseCompletion | null, chord: boolean, still: boolean): boolean {
  const from = completion?.pawn?.from
  const to = completion?.pawn?.to
  const [landed, setLanded] = useState(still)

  useEffect(() => {
    if (still || from === undefined || to === undefined) return
    const steps = prefersReducedMotion() ? [] : landingTimes(from, to)
    const arrive = () => {
      setLanded(true)
      if (isQueen(to) && from < to) sounds.queen()
      else if (chord) sounds.complete()
    }
    const timers = steps.map((at) => window.setTimeout(sounds.pawnStep, at))
    timers.push(window.setTimeout(arrive, (steps.at(-1) ?? 0) + 200))
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [from, to, chord, still])

  return landed
}
