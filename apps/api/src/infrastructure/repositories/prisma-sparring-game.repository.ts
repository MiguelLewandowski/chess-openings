import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import { positionKey, type ISparringGameRepository, type SparringEnding, type StoredSparringGame } from '@chess-openings/domain'
import { findSparringStarts } from '../sparring-starts.query'

const ENDINGS: readonly SparringEnding[] = ['checkmate', 'stalemate', 'draw', 'resigned', 'ongoing']
const toEnding = (value: string): SparringEnding => ENDINGS.find((e) => e === value) ?? 'ongoing'

@Injectable()
export class PrismaSparringGameRepository implements ISparringGameRepository {
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  async findGame(userId: string, gameId: string): Promise<StoredSparringGame | null> {
    const row = await this.prisma.sparringGame.findUnique({
      where: { userId_gameId: { userId, gameId } },
      select: { startFen: true, ending: true, studentMoves: true, reviewedAt: true, xpEarned: true, reviewXp: true },
    })
    if (!row) return null
    return { startFen: row.startFen, ending: toEnding(row.ending), studentMoves: row.studentMoves, reviewed: row.reviewedAt !== null, xpEarned: row.xpEarned, reviewXp: row.reviewXp }
  }

  async isStudiedStart(userId: string, fen: string): Promise<boolean> {
    const key = positionKey(fen)
    const courses = await findSparringStarts(this.prisma, userId)
    return courses.some((course) => course.starts.some((start) => positionKey(start.fen) === key))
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
