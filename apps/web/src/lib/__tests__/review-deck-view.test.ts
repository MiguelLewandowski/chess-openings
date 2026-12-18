import { describe, expect, it } from 'vitest'
import { deckHeadline } from '../review-deck-view'

describe('deckHeadline', () => {
  it('is the empty deck before any lesson', () => {
    expect(deckHeadline(0, { size: 0, total: 0, later: 0 }, null)).toEqual({ kind: 'empty' })
  })

  it("counts today's session and what waits", () => {
    expect(deckHeadline(39, { size: 20, total: 39, later: 19 }, null)).toEqual({ kind: 'today', size: 20, later: 19 })
  })

  it('says the session is done when today\'s quota is used up but cards are still due', () => {
    expect(deckHeadline(39, { size: 0, total: 19, later: 19 }, null)).toEqual({ kind: 'session-done', later: 19 })
  })

  it('says nothing is due only when nothing is, with the next card', () => {
    expect(deckHeadline(39, { size: 0, total: 0, later: 0 }, '2026-12-20T10:00:00.000Z')).toEqual({ kind: 'nothing', nextReview: '2026-12-20T10:00:00.000Z' })
  })
})
