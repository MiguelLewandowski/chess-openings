// Milestones of real study, never of time spent in the app. Each one is reached once and kept
// (the API stores when), so they are defined by a target on a counter of the student's study.
export interface AchievementStats {
  lessonsCompleted: number
  streak: number
  // Runs with no mistake and no hint.
  perfectRuns: number
  // Days the daily goal was reached.
  goalsReached: number
  coursesFinished: number
  level: number
  // Focus blocks counted (with an exercise finished in them).
  pomodoros: number
  // Puzzles solved clean (first try, no hint), counting replays.
  puzzlesSolved: number
  // Games against the engine played to the end (any result, any level).
  sparringGames: number
  // Finished games whose review the student went through.
  gameReviews: number
}

export type AchievementMetric = keyof AchievementStats

export const ACHIEVEMENTS = [
  { key: 'first-lesson', metric: 'lessonsCompleted', target: 1 },
  { key: 'streak-3', metric: 'streak', target: 3 },
  { key: 'perfect-run', metric: 'perfectRuns', target: 1 },
  { key: 'daily-goal', metric: 'goalsReached', target: 1 },
  { key: 'pomodoro-1', metric: 'pomodoros', target: 1 },
  { key: 'puzzles-10', metric: 'puzzlesSolved', target: 10 },
  { key: 'first-game', metric: 'sparringGames', target: 1 },
  { key: 'first-review', metric: 'gameReviews', target: 1 },
  { key: 'streak-7', metric: 'streak', target: 7 },
  { key: 'lessons-10', metric: 'lessonsCompleted', target: 10 },
  { key: 'games-10', metric: 'sparringGames', target: 10 },
  { key: 'level-5', metric: 'level', target: 5 },
  { key: 'course-finished', metric: 'coursesFinished', target: 1 },
  { key: 'streak-30', metric: 'streak', target: 30 },
  { key: 'lessons-50', metric: 'lessonsCompleted', target: 50 },
  { key: 'pomodoro-10', metric: 'pomodoros', target: 10 },
  { key: 'puzzles-100', metric: 'puzzlesSolved', target: 100 },
  { key: 'level-10', metric: 'level', target: 10 },
] as const satisfies readonly { key: string; metric: AchievementMetric; target: number }[]

export type AchievementKey = (typeof ACHIEVEMENTS)[number]['key']

export function isAchievementKey(value: string): value is AchievementKey {
  return ACHIEVEMENTS.some((a) => a.key === value)
}

// Every milestone the stats reach now, in the list's order.
export function reachedAchievements(stats: AchievementStats): AchievementKey[] {
  return ACHIEVEMENTS.filter((a) => stats[a.metric] >= a.target).map((a) => a.key)
}

export interface AchievementProgress {
  key: AchievementKey
  current: number
  target: number
}

// The locked milestones, closest to done first (largest share of the target), up to `limit`: what
// the achievements screen shows "on the way". Ties keep the list's order.
export function achievementsInProgress(stats: AchievementStats, unlocked: readonly string[], limit: number): AchievementProgress[] {
  return ACHIEVEMENTS.flatMap((a) => {
    // Already reached but not stored yet (an old student before the backfill): not "next".
    if (unlocked.includes(a.key) || stats[a.metric] >= a.target) return []
    const current = Math.min(stats[a.metric], a.target)
    // Everyone starts at level 1: count the levels climbed, not the one given.
    const floor = a.metric === 'level' ? 1 : 0
    return [{ progress: { key: a.key, current, target: a.target }, share: (current - floor) / (a.target - floor) }]
  })
    .sort((a, b) => b.share - a.share)
    .slice(0, limit)
    .map((entry) => entry.progress)
}

// The locked milestone closest to done (largest share of its target), to show what comes next:
// right after a reward is when motivation drops, and a visible next step brings it back.
export function nextAchievement(stats: AchievementStats, unlocked: readonly string[]): AchievementProgress | null {
  return achievementsInProgress(stats, unlocked, 1)[0] ?? null
}
