import type { CompletionCelebration, LevelProgress } from '@chess-openings/domain'

// Which moments of a finished run deserve more than the ordinary chord.
export function celebrationHighlights(c: CompletionCelebration): { fanfare: boolean } {
  const levelUp = c.levelAfter.level > c.levelBefore.level
  return { fanfare: levelUp || Boolean(c.dailyGoal.reachedNow) || c.newAchievements.length > 0 || c.earnedFreeze }
}

export function levelShare({ xpIntoLevel, xpForNextLevel }: LevelProgress): number {
  return xpForNextLevel > 0 ? Math.min(1, xpIntoLevel / xpForNextLevel) : 1
}
