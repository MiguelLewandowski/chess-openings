import type { LevelProgress } from '@chess-openings/domain'
import { reviewSession } from '@/lib/review-session'

// What the drawer at the foot of the menu shows ("Na mesa hoje"), from data the app already has:
// the reviews of today's session, the streak and the level. Only presentation; the session is the
// same one the plan of the day promises (reviewSession), so the two never disagree.
export interface DeskSummary {
  // Lines left in today's session: the counter beside "Hoje" in the menu.
  pendingReviews: number
  reviewsDone: number
  // Done plus left: the length of the day's session.
  reviewsTotal: number
  streak: number
  xp: number
  level: number
  levelPercent: number
  xpToNext: number
}

export interface DeskInput {
  dueCount: number
  reviewedToday: number
  streak: number
  xp: number
  level: LevelProgress
}

export function deskSummary({ dueCount, reviewedToday, streak, xp, level }: DeskInput): DeskSummary {
  const { size } = reviewSession(dueCount, reviewedToday)
  const span = Math.max(1, level.xpForNextLevel)
  return {
    pendingReviews: size,
    reviewsDone: reviewedToday,
    reviewsTotal: reviewedToday + size,
    streak,
    xp,
    level: level.level,
    levelPercent: Math.round((Math.min(level.xpIntoLevel, span) / span) * 100),
    xpToNext: Math.max(0, level.xpForNextLevel - level.xpIntoLevel),
  }
}

const NUMERALS: [number, string][] = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

// The menu numbers its chapters like a book's contents. Only small numbers occur here.
export function toRoman(value: number): string {
  let rest = value
  let out = ''
  for (const [amount, letters] of NUMERALS) {
    while (rest >= amount) {
      out += letters
      rest -= amount
    }
  }
  return out
}
