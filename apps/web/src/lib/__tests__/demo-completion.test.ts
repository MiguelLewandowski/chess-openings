import { describe, expect, it } from 'vitest'
import { practiceXp } from '@chess-openings/domain'
import { demoCompletion } from '@/lib/demo-completion'
import { reviewSchedule } from '@/lib/review-schedule'

const NOW = new Date('2026-12-17T12:00:00Z')
const days = (iso: string | null) => (iso ? Math.round((new Date(iso).getTime() - NOW.getTime()) / 86_400_000) : null)

describe('demoCompletion', () => {
  it('gives a clean run the top score, its XP and the first SM-2 interval', () => {
    const result = demoCompletion({ mistakes: 0, pieceHints: 0, revealedMoves: 0 }, NOW)
    expect(result.quality).toBe(5)
    expect(result.xpEarned).toBe(practiceXp(5))
    expect(result.intervalDays).toBe(reviewSchedule(5, 1)[0])
    expect(days(result.nextReview)).toBe(result.intervalDays)
  })

  it('scores a bumpy run lower, as the app would', () => {
    const clean = demoCompletion({ mistakes: 0, pieceHints: 0, revealedMoves: 0 }, NOW)
    const bumpy = demoCompletion({ mistakes: 3, pieceHints: 1, revealedMoves: 1 }, NOW)
    expect(bumpy.quality).toBeLessThan(clean.quality)
    expect(bumpy.xpEarned).toBeLessThanOrEqual(clean.xpEarned)
  })

  it('brings a failed line back the next day', () => {
    const failed = demoCompletion({ mistakes: 6, pieceHints: 3, revealedMoves: 3 }, NOW)
    expect(failed.quality).toBeLessThan(3)
    expect(days(failed.nextReview)).toBe(1)
  })
})
