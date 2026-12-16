import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { ISparringGameRepository, SparringEnding, StoredSparringGame } from '@chess-openings/domain'

const ENDINGS: readonly SparringEnding[] = ['checkmate', 'stalemate', 'draw', 'resigned', 'ongoing']
const toEnding = (value: string): SparringEnding => ENDINGS.find((e) => e === value) ?? 'ongoing'

@Injectable()
export class PrismaSparringGameRepository implements ISparringGameRepository {
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findGame(userId: string, gameId: string): Promise<StoredSparringGame | null> {
    const row = await this.prisma.sparringGame.findUnique({
      where: { userId_gameId: { userId, gameId } },
      select: { ending: true, studentMoves: true, reviewedAt: true, xpEarned: true, reviewXp: true },
    })
    if (!row) return null
    return { ending: toEnding(row.ending), studentMoves: row.studentMoves, reviewed: row.reviewedAt !== null, xpEarned: row.xpEarned, reviewXp: row.reviewXp }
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
