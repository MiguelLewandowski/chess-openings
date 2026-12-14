import { currentStreak } from './UserProgress'

// What a student account holds that a merge has to reconcile. Rows are identified by what makes
// them unique per user (exercise, attempt, family, course), so the plan can say which ones move.
export interface AccountSnapshot {
  userId: string
  xp: number
  streak: number
  lastStudyDate: Date | null
  styleArchetype: string | null
  progress: { exerciseId: string; updatedAt: Date }[]
  submissionAttemptIds: string[]
  choiceFamilies: string[]
  courses: string[]
}

// The guest's rows listed here change owner to the account (replacing the account's row for the
// same exercise); everything else of the guest is deleted together with it.
export interface GuestMergePlan {
  guestId: string
  accountId: string
  user: { xp: number; streak: number; lastStudyDate: Date | null; styleArchetype: string | null }
  progressFromGuest: string[]
  submissionsFromGuest: string[]
  choicesFromGuest: string[]
  coursesFromGuest: string[]
}

const latest = (a: Date | null, b: Date | null): Date | null => {
  if (!a) return b
  if (!b) return a
  return a.getTime() >= b.getTime() ? a : b
}

/**
 * Folds a guest account into a real one when someone logs in while browsing as a guest.
 *
 * - SM-2 state: the most recent per exercise wins, since SM-2 schedules from the last answer.
 * - XP: summed. The guest earned it only on the guest account, and the merge runs once (the
 *   guest is deleted in the same transaction), so nothing is counted twice.
 * - Streak: the longer of the two still-alive streaks, dated by the latest study day. Two
 *   streaks that touch (account yesterday, guest today) may show one day less than the truth;
 *   adding them could show days that never happened.
 * - Choices, courses and style: the account's own decisions win; the guest only fills gaps.
 */
export function planGuestMerge(guest: AccountSnapshot, account: AccountSnapshot, now: Date = new Date()): GuestMergePlan {
  const accountProgress = new Map(account.progress.map((p) => [p.exerciseId, p.updatedAt.getTime()]))
  const progressFromGuest = guest.progress
    .filter((p) => {
      const mine = accountProgress.get(p.exerciseId)
      return mine === undefined || p.updatedAt.getTime() > mine
    })
    .map((p) => p.exerciseId)

  const missing = (from: string[], present: string[]) => {
    const have = new Set(present)
    return from.filter((item) => !have.has(item))
  }

  return {
    guestId: guest.userId,
    accountId: account.userId,
    user: {
      xp: account.xp + guest.xp,
      streak: Math.max(
        currentStreak(guest.lastStudyDate, guest.streak, now),
        currentStreak(account.lastStudyDate, account.streak, now),
      ),
      lastStudyDate: latest(guest.lastStudyDate, account.lastStudyDate),
      styleArchetype: account.styleArchetype ?? guest.styleArchetype,
    },
    progressFromGuest,
    submissionsFromGuest: missing(guest.submissionAttemptIds, account.submissionAttemptIds),
    choicesFromGuest: missing(guest.choiceFamilies, account.choiceFamilies),
    coursesFromGuest: missing(guest.courses, account.courses),
  }
}
