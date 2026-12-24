import { INITIAL_SM2_STATE, PAWN_HOME, walkPawn, applySM2, practiceXpBreakdown, reviewQuality, type ExerciseCompletion, type PracticeAttempt } from '@chess-openings/domain'

// The landing's lesson is played by a visitor, with no account and nothing recorded: its end
// screen gets the result the server would have answered for a first run of a new line, from the
// same domain rules (the SM-2 quality, the XP with its bonuses, the first interval and its date),
// so the closing it shows is the app's own.
export function demoCompletion(attempt: PracticeAttempt, studentMoves: number, now: Date = new Date()): ExerciseCompletion {
  const quality = reviewQuality(attempt, studentMoves)
  const sm2 = applySM2(INITIAL_SM2_STATE, quality, now)
  return {
    quality,
    xpEarned: practiceXpBreakdown(attempt, { kind: 'new', early: false }).total,
    intervalDays: sm2.interval,
    nextReview: sm2.nextReview.toISOString(),
    pawn: { from: PAWN_HOME, to: walkPawn(PAWN_HOME, { quality, revealedMoves: attempt.revealedMoves, before: null }, now), daysAway: null },
  }
}
