import type { Prisma } from '@prisma/client'
import { MIN_STUDENT_MOVES_FOR_XP } from '@chess-openings/domain'

// The two counters of the sparring achievements (see AchievementStats): full games (the same
// rule as isFullGame) and the reviews of full games.
export async function sparringCounts(db: Prisma.TransactionClient, userId: string): Promise<{ sparringGames: number; gameReviews: number }> {
  const [sparringGames, gameReviews] = await Promise.all([
    db.sparringGame.count({ where: { userId, ending: { not: 'ongoing' }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } } }),
    db.sparringGame.count({ where: { userId, reviewedAt: { not: null }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } } }),
  ])
  return { sparringGames, gameReviews }
}
