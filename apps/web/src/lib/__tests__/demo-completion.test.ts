import { describe, expect, it } from 'vitest'
import { INITIAL_SM2_STATE, applySM2, practiceXpBreakdown } from '@chess-openings/domain'
import { demoCompletion } from '@/lib/demo-completion'

const NOW = new Date('2026-12-17T12:00:00Z')
const CLEAN = { mistakes: 0, pieceHints: 0, revealedMoves: 0, bestCombo: 12 }

describe('demoCompletion', () => {
  it('pays what the app pays a first run of a new line, the combo bonus included', () => {
    const result = demoCompletion(CLEAN, NOW)
    expect(result.quality).toBe(5)
    expect(result.xpEarned).toBe(practiceXpBreakdown(CLEAN, { kind: 'new', early: false }).total)
    expect(result.xpEarned).toBeGreaterThan(demoCompletion({ ...CLEAN, bestCombo: 0 }, NOW).xpEarned)
  })

  it('takes the interval and the date of the next review from SM-2', () => {
    const result = demoCompletion(CLEAN, NOW)
    const sm2 = applySM2(INITIAL_SM2_STATE, 5, NOW)
    expect(result.intervalDays).toBe(sm2.interval)
    expect(result.nextReview).toBe(sm2.nextReview.toISOString())
  })

  it('scores a bumpy run lower and brings a failed line back the next day', () => {
    const bumpy = demoCompletion({ mistakes: 3, pieceHints: 1, revealedMoves: 1, bestCombo: 1 }, NOW)
    expect(bumpy.quality).toBeLessThan(3)
    expect(bumpy.xpEarned).toBeLessThan(demoCompletion(CLEAN, NOW).xpEarned)
    expect(bumpy.intervalDays).toBe(1)
  })
})
