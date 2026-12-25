import { Inject, Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { IPuzzleRepository, PuzzlePlayerRecord, PuzzleRecord, PuzzleXpEntry, RushRunState } from '@chess-openings/domain'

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

  // Replays do not count: only rated answers grow or break the run.
  async solvedInARow(userId: string): Promise<number> {
    const last = await this.prisma.puzzleAttempt.findMany({
      where: { userId, rated: true },
      orderBy: { createdAt: 'desc' },
      take: RUN_LOOKBACK,
      select: { result: true },
    })
    const miss = last.findIndex((a) => a.result !== 'solved')
    return miss === -1 ? last.length : miss
  }

  async servedAt(userId: string, puzzleId: string): Promise<Date | null> {
    const serve = await this.prisma.puzzleServe.findUnique({ where: { userId_puzzleId: { userId, puzzleId } }, select: { servedAt: true } })
    return serve?.servedAt ?? null
  }

  // Cards from the student's own mistakes, the moves of their repertoire and the safety drill are the same tactics training: their
  // XP shares the cap.
  async puzzleXpSince(userId: string, since: Date): Promise<PuzzleXpEntry[]> {
    const [attempts, runs, mistakes, safety, repertoire] = await Promise.all([
      this.prisma.puzzleAttempt.findMany({ where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } }, select: { createdAt: true, xpEarned: true } }),
      this.prisma.puzzleRushRun.findMany({ where: { userId, xpEarned: { gt: 0 }, finishedAt: { gte: since } }, select: { finishedAt: true, xpEarned: true } }),
      this.prisma.gameMistakeAttempt.findMany({ where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } }, select: { createdAt: true, xpEarned: true } }),
      this.prisma.safetyAttempt.findMany({ where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } }, select: { createdAt: true, xpEarned: true } }),
      this.prisma.repertoireAttempt.findMany({ where: { userId, xpEarned: { gt: 0 }, createdAt: { gte: since } }, select: { createdAt: true, xpEarned: true } }),
    ])
    return [
      ...attempts.map((a) => ({ at: a.createdAt, xp: a.xpEarned, rush: false })),
      ...runs.flatMap((r) => (r.finishedAt ? [{ at: r.finishedAt, xp: r.xpEarned, rush: true }] : [])),
      ...[...mistakes, ...safety, ...repertoire].map((a) => ({ at: a.createdAt, xp: a.xpEarned, rush: false })),
    ]
  }

  async findRushRun(userId: string, runId: string): Promise<RushRunState | null> {
    const run = await this.prisma.puzzleRushRun.findFirst({ where: { id: runId, userId }, select: { startedAt: true, puzzleIds: true, finishedAt: true } })
    return run ? { startedAt: run.startedAt, served: run.puzzleIds.length, finished: run.finishedAt !== null } : null
  }
}
