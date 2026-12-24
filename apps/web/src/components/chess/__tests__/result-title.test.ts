import { describe, expect, it } from 'vitest'
import type { ExerciseCompletion } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { nextReviewText, resultTitle } from '../CoachConsole'

const m = messagesFor('pt').chess.result
const failed = (nextReview: string | null): ExerciseCompletion => ({ quality: 1, xpEarned: 6, intervalDays: nextReview ? 1 : null, nextReview, pawn: null })

describe('resultTitle', () => {
  it('promises to reinforce only what will come back', () => {
    expect(resultTitle(m, failed('2026-12-15T03:00:00.000Z'), true)).toBe(m.reinforce)
    // A Critical card and a tutorial have no review date.
    expect(resultTitle(m, failed(null), true)).toBe(m.almost)
    expect(resultTitle(m, failed(null), false)).toBe(m.almost)
  })
})

describe('nextReviewText', () => {
  it('counts Brasília days: at 21h15 the review of tomorrow is still tomorrow', () => {
    const night = new Date('2026-12-15T00:15:00Z')
    expect(nextReviewText(m, 'pt', '2026-12-15T05:15:00.000Z', night)).toBe(m.tomorrow)
  })
})
