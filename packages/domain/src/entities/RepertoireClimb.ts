import type { PieceColor } from '../services/IGameHistorySource'
import { isBandAbove, type RatingBand } from './RatingBand'
import { becomesEssential, type RepertoireReading } from './RepertoireGap'

export interface ClimbedGap {
  color: PieceColor
  line: string[]
  // The part of the games with this side that gets there against each band, 0–1. Zero: under 1 in 100.
  reach: Record<RatingBand, number>
}

// One that crossed the line by a hair is just as common as before: it stays a gap on the page only.
const BECAME_COMMON = 1.5

// What became common for who moved up from one band to another, and has no answer yet. Every reading
// must look at the same number of moves: a position nobody looked at is not a rare one.
export function climbedGaps(color: PieceColor, readings: Readonly<Record<RatingBand, Pick<RepertoireReading, 'gaps'>>>, from: RatingBand, to: RatingBand): ClimbedGap[] {
  if (!isBandAbove(to, from)) return []
  return becomesEssential(readings[from].gaps, readings[to].gaps).flatMap(({ key, line, reach }) => {
    const reachIn = (band: RatingBand) => readings[band].gaps.find((gap) => gap.key === key)?.reach ?? 0
    if (reach < reachIn(from) * BECAME_COMMON) return []
    return {
      color,
      line: [...line],
      reach: { UP_TO_1000: reachIn('UP_TO_1000'), FROM_1000: reachIn('FROM_1000'), FROM_1400: reachIn('FROM_1400'), FROM_1800: reachIn('FROM_1800') },
    }
  })
}
