import { describe, expect, it } from 'vitest'
import { comesBackForReview } from '../ReviewCard'

describe('comesBackForReview', () => {
  it("brings back a lesson's line and its Trap cards, not the Critical ones", () => {
    expect(comesBackForReview(null)).toBe(true)
    expect(comesBackForReview('TRAP')).toBe(true)
    expect(comesBackForReview('CRITICAL')).toBe(false)
  })
})
