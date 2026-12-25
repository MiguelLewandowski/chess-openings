import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { positionKey, type ISparringGameRepository, type SparringEnding, type StoredSparringGame } from '@chess-openings/domain'
import { findLockedLessonIds } from '../lesson-access.query'

const ENDINGS: readonly SparringEnding[] = ['checkmate', 'stalemate', 'draw', 'resigned', 'ongoing']
const toEnding = (value: string): SparringEnding => ENDINGS.find((e) => e === value) ?? 'ongoing'

@Injectable()
export class PrismaSparringGameRepository implements ISparringGameRepository {
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findGame(userId: string, gameId: string): Promise<StoredSparringGame | null> {
    const row = await this.prisma.sparringGame.findUnique({
      where: { userId_gameId: { userId, gameId } },
      select: { startFen: true, moves: true, player: true, ending: true, studentMoves: true, reviewedAt: true, xpEarned: true, reviewXp: true },
    })
    if (!row) return null
    const { moves, ending, reviewedAt, ...game } = row
    return { ...game, moveCount: moves.length, ending: toEnding(ending), reviewed: reviewedAt !== null }
  }

  async isLessonPosition(userId: string, fen: string): Promise<boolean> {
    // The move counters do not change the position, so only the fields before them are compared.
    const samePosition = { startsWith: `${positionKey(fen)} ` }
    const [lessons, locked] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { retiredAt: null, exercises: { some: { retiredAt: null, OR: [{ initialFen: samePosition }, { moves: { some: { fen: samePosition } } }] } } },
        select: { id: true },
      }),
      findLockedLessonIds(this.prisma, userId),
    ])
    return lessons.some((lesson) => !locked.has(lesson.id))
  }

  async paidGameTimes(userId: string, since: Date): Promise<Date[]> {
    const rows = await this.prisma.sparringGame.findMany({
      where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } },
      select: { createdAt: true },
    })
    return rows.map((r) => r.createdAt)
  }

  async paidReviewTimes(userId: string, since: Date): Promise<Date[]> {
    const rows = await this.prisma.sparringGame.findMany({
      where: { userId, reviewXp: { gt: 0 }, reviewedAt: { gte: since } },
      select: { reviewedAt: true },
    })
    return rows.flatMap((r) => (r.reviewedAt ? [r.reviewedAt] : []))
  }
}
