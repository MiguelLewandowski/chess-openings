import { practiceQuality, practiceXp, type ExerciseCompletion, type PracticeAttempt } from '@chess-openings/domain'
import { reviewSchedule } from './review-schedule'

const DAY_MS = 24 * 60 * 60 * 1000

// The landing's lesson is played by a visitor, with no account and nothing recorded: its end
// screen gets the result the server would have answered, from the same domain rules (the SM-2
// quality, the XP and the first interval), so the closing it shows is the app's own.
export function demoCompletion(attempt: PracticeAttempt, now: Date = new Date()): ExerciseCompletion {
  const quality = practiceQuality(attempt)
  const [intervalDays] = reviewSchedule(quality, 1)
  return {
    quality,
    xpEarned: practiceXp(quality),
    intervalDays,
    nextReview: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
  }
}
