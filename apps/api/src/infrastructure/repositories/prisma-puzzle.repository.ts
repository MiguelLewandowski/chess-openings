import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { IPuzzleRepository, PuzzlePlayerRecord, PuzzleRecord } from '@chess-openings/domain'

// How far back the combo looks: a run longer than this pays the capped bonus anyway.
const RUN_LOOKBACK = 20

@Injectable()
export class PrismaPuzzleRepository implements IPuzzleRepository {
  // The Nest client or a transaction's, like PrismaUserRepository.
  constructor(@Inject(PrismaService) private readonly prisma: Prisma.TransactionClient) {}

  findPuzzle(puzzleId: string): Promise<PuzzleRecord | null> {
    return this.prisma.puzzle.findUnique({ where: { id: puzzleId }, select: { id: true, rating: true } })
  }

  findPlayer(userId: string): Promise<PuzzlePlayerRecord | null> {
    return this.prisma.puzzleProfile.findUnique({ where: { userId }, select: { rating: true, ratedAttempts: true, rushBest: true } })
  }

  async hasAttempted(userId: string, puzzleId: string): Promise<boolean> {
    return (await this.prisma.puzzleAttempt.count({ where: { userId, puzzleId }, take: 1 })) > 0
  }

  async solvedInARow(userId: string): Promise<number> {
    const last = await this.prisma.puzzleAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: RUN_LOOKBACK,
      select: { result: true },
    })
    const miss = last.findIndex((a) => a.result !== 'solved')
    return miss === -1 ? last.length : miss
  }
}
