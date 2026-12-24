// The habit state of a user: streak, its days off, XP and the XP of the day. The name stays from
// when it held only the streak.
export interface UserStreak {
  streak: number
  lastStudyDate: Date | null
  bestStreak: number
  // Days off inside the run (see Streak).
  frozenDays: string[]
  xp: number
  dailyXp: number
  dailyXpDate: Date | null
  // The daily goal the student chose, null while they have not (see effectiveDailyGoal).
  dailyGoal: number | null
}

export interface IUserRepository {
  findStreak(userId: string): Promise<UserStreak | null>
  updateProgress(userId: string, streak: number, xpIncrement: number): Promise<void>
  saveDailyGoal(userId: string, goal: number): Promise<void>
}
