import { addDailyXp, xpEarnedToday, type DailyXp } from './DailyGoal'
import type { PawnRank } from './LessonPawn'
import { keepRestDays, restDaysCover, type StreakState } from './Streak'
import { studyDaysBetween, studyDaysMissed } from './StudyDay'
import { brasiliaDay } from './StudyReminder'

// A card that comes back by spaced repetition (a mistake from the student's games, a safety
// question). The key is what makes it unique per user.
export interface MergeableCard {
  id: string
  key: string
  // Null while it was never answered.
  answeredAt: Date | null
}

export interface MergeablePuzzleProfile {
  rating: number
  ratedAttempts: number
  rushBest: number
}

// What a student account holds that a merge has to reconcile. Rows are identified by what makes
// them unique per user (exercise, family, course), so the plan can say which ones move. Plain
// history (attempts, games, focus blocks, achievements) is not here: it needs no decision, every
// row the account does not already have moves.
export interface AccountSnapshot extends StreakState, DailyXp {
  userId: string
  email: string
  xp: number
  dailyGoal: number | null
  styleArchetype: string | null
  puzzleProfile: MergeablePuzzleProfile | null
  progress: { exerciseId: string; updatedAt: Date; rank: PawnRank }[]
  mistakeCards: MergeableCard[]
  safetyCards: MergeableCard[]
  choiceFamilies: string[]
  courses: string[]
}

export interface CardMergePlan {
  // Guest cards the account lacks: they change owner.
  move: string[]
  // The same card on both sides: the account's stays and receives the guest's answers, plus its
  // schedule when the guest answered last.
  fold: { guestCardId: string; accountCardId: string; takeSchedule: boolean }[]
}

// The guest's rows listed here change owner to the account (replacing the account's row for the
// same exercise); a row of the guest that lost to the account's is deleted together with it.
export interface GuestMergePlan {
  guestId: string
  accountId: string
  user: StreakState & DailyXp & { xp: number; dailyGoal: number | null; styleArchetype: string | null }
  puzzleProfile: MergeablePuzzleProfile | null
  progressFromGuest: string[]
  // Exercises whose surviving row is behind the other one's pawn: a pawn never goes back.
  pawns: { exerciseId: string; rank: PawnRank }[]
  mistakeCards: CardMergePlan
  safetyCards: CardMergePlan
  choicesFromGuest: string[]
  coursesFromGuest: string[]
}

// The run that ended first is carried up to the end of the other one: the days the other account
// studied after it count, the ones nobody studied are days off, and more of them than their week
// allows breaks it (the rule of advanceStreak). No day is counted twice, and none is made up.
function mergeHabit(guest: StreakState, account: StreakState): StreakState {
  const best = Math.max(guest.best, account.best, guest.streak, account.streak)
  if (!guest.lastStudyDate || !account.lastStudyDate) {
    const { lastStudyDate, streak, restDays } = guest.lastStudyDate ? guest : account
    return { lastStudyDate, streak, best, restDays }
  }

  const [earlier, later] = account.lastStudyDate <= guest.lastStudyDate ? [account, guest] : [guest, account]
  const from = earlier.lastStudyDate as Date
  const lastStudyDate = later.lastStudyDate as Date
  if (studyDaysBetween(from, lastStudyDate) === 0) {
    const { streak, restDays } = earlier.streak > later.streak ? earlier : later
    return { lastStudyDate, streak, best, restDays }
  }

  const daysAfter = [...studyDaysMissed(from, lastStudyDate), brasiliaDay(lastStudyDate)]
  const offAfter = daysAfter.filter((day) => later.restDays.includes(day))
  const open = daysAfter.filter((day) => !offAfter.includes(day))
  const studied = Math.min(later.streak, open.length)
  const missed = [...open.slice(0, open.length - studied), ...offAfter]
  const joined = earlier.streak + studied
  if (joined <= later.streak || !restDaysCover(earlier.restDays, missed)) return { lastStudyDate, streak: later.streak, best, restDays: later.restDays }
  return { lastStudyDate, streak: joined, best: Math.max(best, joined), restDays: keepRestDays([...earlier.restDays, ...missed]) }
}

// The XP of the day: summed when both studied on the same day, else the latest day's.
function mergeDailyXp(guest: DailyXp, account: DailyXp): DailyXp {
  const pick = ({ dailyXp, dailyXpDate }: DailyXp): DailyXp => ({ dailyXp, dailyXpDate })
  if (!guest.dailyXpDate) return pick(account)
  if (!account.dailyXpDate) return pick(guest)
  const [earlier, later] = account.dailyXpDate <= guest.dailyXpDate ? [account, guest] : [guest, account]
  return addDailyXp(later, xpEarnedToday(earlier, later.dailyXpDate as Date), later.dailyXpDate as Date)
}

// The account's own rating wins; a guest's rating only fills in for an account that never had a
// rated puzzle. The quick-run record is the best of the two.
function mergePuzzleProfile(guest: MergeablePuzzleProfile | null, account: MergeablePuzzleProfile | null): MergeablePuzzleProfile | null {
  if (!guest || !account) return account ?? guest
  const { rating, ratedAttempts } = account.ratedAttempts > 0 ? account : guest
  return { rating, ratedAttempts, rushBest: Math.max(guest.rushBest, account.rushBest) }
}

function mergeCards(guest: MergeableCard[], account: MergeableCard[]): CardMergePlan {
  const mine = new Map(account.map((card) => [card.key, card]))
  const plan: CardMergePlan = { move: [], fold: [] }
  for (const card of guest) {
    const same = mine.get(card.key)
    if (!same) plan.move.push(card.id)
    else {
      const takeSchedule = card.answeredAt !== null && (same.answeredAt === null || card.answeredAt > same.answeredAt)
      plan.fold.push({ guestCardId: card.id, accountCardId: same.id, takeSchedule })
    }
  }
  return plan
}

/**
 * Folds a guest account into a real one when someone logs in while browsing as a guest.
 *
 * - SM-2 state (lessons and cards): the most recent answer wins, since SM-2 schedules from it.
 * - XP: summed. The guest earned it only on the guest account, and the merge runs once (the
 *   guest is deleted in the same transaction), so nothing is counted twice.
 * - Pawns: the one further ahead, whichever schedule won.
 * - Streak: the two runs joined on the calendar, days off included (see mergeHabit).
 * - Choices, courses, style, daily goal and puzzle rating: the account's own win; the guest only
 *   fills gaps.
 */
export function planGuestMerge(guest: AccountSnapshot, account: AccountSnapshot): GuestMergePlan {
  const accountProgress = new Map(account.progress.map((p) => [p.exerciseId, p]))
  const wins = (p: AccountSnapshot['progress'][number], mine: AccountSnapshot['progress'][number] | undefined) => !mine || p.updatedAt > mine.updatedAt
  const progressFromGuest = guest.progress.filter((p) => wins(p, accountProgress.get(p.exerciseId))).map((p) => p.exerciseId)
  const pawns = guest.progress.flatMap((p) => {
    const mine = accountProgress.get(p.exerciseId)
    if (!mine) return []
    const [kept, dropped] = wins(p, mine) ? [p, mine] : [mine, p]
    return dropped.rank > kept.rank ? [{ exerciseId: p.exerciseId, rank: dropped.rank }] : []
  })

  const missing = (from: string[], present: string[]) => {
    const have = new Set(present)
    return from.filter((item) => !have.has(item))
  }

  return {
    guestId: guest.userId,
    accountId: account.userId,
    user: {
      xp: account.xp + guest.xp,
      ...mergeHabit(guest, account),
      ...mergeDailyXp(guest, account),
      dailyGoal: account.dailyGoal ?? guest.dailyGoal,
      styleArchetype: account.styleArchetype ?? guest.styleArchetype,
    },
    puzzleProfile: mergePuzzleProfile(guest.puzzleProfile, account.puzzleProfile),
    progressFromGuest,
    pawns,
    mistakeCards: mergeCards(guest.mistakeCards, account.mistakeCards),
    safetyCards: mergeCards(guest.safetyCards, account.safetyCards),
    choicesFromGuest: missing(guest.choiceFamilies, account.choiceFamilies),
    coursesFromGuest: missing(guest.courses, account.courses),
  }
}
