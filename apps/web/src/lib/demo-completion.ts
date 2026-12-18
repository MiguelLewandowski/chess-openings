import { INITIAL_SM2_STATE, applySM2, practiceQuality, practiceXpBreakdown, type ExerciseCompletion, type PracticeAttempt } from '@chess-openings/domain'

// The landing's lesson is played by a visitor, with no account and nothing recorded: its end
// screen gets the result the server would have answered for a first run of a new line, from the
// same domain rules (the SM-2 quality, the XP with its bonuses, the first interval and its date),
// so the closing it shows is the app's own.
export function demoCompletion(attempt: PracticeAttempt, now: Date = new Date()): ExerciseCompletion {
  const quality = practiceQuality(attempt)
  const sm2 = applySM2(INITIAL_SM2_STATE, quality, now)
  return {
    quality,
    xpEarned: practiceXpBreakdown(attempt, { kind: 'new', early: false }).total,
    intervalDays: sm2.interval,
    nextReview: sm2.nextReview.toISOString(),
  }
}
