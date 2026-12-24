'use client'

import { useEffect } from 'react'
import { isQueen, type ExerciseCompletion } from '@chess-openings/domain'
import { EngravedPiece, PawnFile, type EngravedSide } from '@/components/ui'
import { landingTimes } from '@/components/ui/PrintedBoard'
import { useI18n } from '@/i18n/client'
import { formatDate } from '@/i18n/format'
import { pawnClosing, pawnLabel } from '@/lib/pawn'
import { sounds } from '@/lib/sound'

// The end of a lesson told by its pawn: it walks to the square this run earned, and the squares
// ahead say what it takes to reach them. A pawn that becomes a queen gets the page's one scene:
// the queen stamped large, with the date. Before the server answers, the room is kept.
// The words belong to the course's page, so `side` is the colour the student plays in it.
export function PawnWalk({ completion, side, className }: { completion: ExerciseCompletion | null; side: EngravedSide; className?: string }) {
  const { t, locale } = useI18n()
  const pawn = completion?.pawn ?? null
  const from = pawn?.from
  const to = pawn?.to

  // One knock as each step lands; a queen lands as a stamp. Without movement, one sound at once.
  useEffect(() => {
    if (from === undefined || to === undefined || to <= from) return
    const landed = (last: boolean) => (last && isQueen(to) ? sounds.queen() : sounds.pawnStep())
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      landed(true)
      return
    }
    const times = landingTimes(from, to)
    const timers = times.map((at, i) => window.setTimeout(() => landed(i === times.length - 1), at))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [from, to])

  if (!completion) return <div className={className ?? 'h-[241px]'} aria-busy />
  const closing = pawnClosing(t.pawn, locale, completion)
  if (!pawn || !closing) return null
  const last = landingTimes(pawn.from, pawn.to).at(-1) ?? 0
  // A queen remembered on its day has no way left to walk: the light on its square goes off.
  const remembered = isQueen(pawn.from) && pawn.daysAway !== null && completion.quality >= 3

  return (
    <div data-pawn-walk className="flex min-h-0 flex-1 flex-col">
      <PawnFile side={side} rank={pawn.to} from={pawn.from} label={pawnLabel(t.pawn, locale, pawn.to)} notes={closing.notes} lit={remembered ? pawn.to : null} goesOff className={className}>
        {closing.promoted ? (
          <div className="flex min-w-0 flex-1 flex-col items-center justify-center text-center">
            <EngravedPiece kind="queen" side={side} size={180} className="stamp-down h-auto min-h-0 max-w-full shrink" delay={last} />
            <p className="mt-1 text-caption text-ink-600">{formatDate(locale, new Date(), { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
        ) : undefined}
      </PawnFile>
      {closing.back && <p className="mt-2 text-caption text-ink-700">{closing.back}</p>}
    </div>
  )
}
