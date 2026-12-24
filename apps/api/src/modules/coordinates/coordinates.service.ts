import { BadRequestException, ConflictException, Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  FROZEN_DAYS_KEPT,
  FinishCoordinateRound,
  InvalidCoordinateRoundError,
  WARMUP_XP,
  coordinateXp,
  type CoordinateOverview,
  type CoordinateRoundInput,
  type CoordinateRoundKind,
  type CoordinateRoundOutcome,
  type CoordinateMode,
  type CoordinateSide,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaCoordinateRoundRepository } from '../../infrastructure/repositories/prisma-coordinate-round.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { ProgressService } from '../progress/progress.service'

// The last rounds shown beside the drill, so the student sees the progress.
const RECENT_ROUNDS = 5

@Injectable()
export class CoordinatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
  ) {}

  async overview(userId: string): Promise<CoordinateOverview> {
    const [rounds, recent] = await Promise.all([
      this.prisma.coordinateRound.count({ where: { userId } }),
      this.prisma.coordinateRound.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: RECENT_ROUNDS }),
    ])
    return {
      rounds,
      recent: recent.map((r) => ({
        kind: r.kind as CoordinateRoundKind,
        mode: r.mode as CoordinateMode,
        side: r.side as CoordinateSide,
        correct: r.correct,
        total: r.total,
        bestCombo: r.bestCombo,
        at: r.createdAt.toISOString(),
      })),
    }
  }

  // A round closes once: a resend of the same roundId answers what was recorded, without paying again.
  async finish(userId: string, roundId: string, round: CoordinateRoundInput): Promise<CoordinateRoundOutcome> {
    const recorded = await this.findRound(userId, roundId)
    if (recorded) return recorded
    try {
      const outcome = await this.prisma.$transaction(async (tx) => {
        // Under the student's lock, two sends of the same round queue here.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
        // Null: the other send got here first. It is answered after this transaction: reading the
        // day in here takes a second connection while holding the lock.
        if (await tx.coordinateRound.findUnique({ where: { userId_roundId: { userId, roundId } }, select: { id: true } })) return null
        const result = await new FinishCoordinateRound(new PrismaCoordinateRoundRepository(tx), new PrismaUserRepository(tx)).execute({ userId, round })
        await tx.coordinateRound.create({
          data: {
            userId,
            roundId,
            kind: round.kind ?? 'full',
            mode: round.mode,
            side: round.side,
            correct: result.correct,
            total: result.total,
            bestCombo: result.bestCombo,
            xpEarned: result.xpEarned,
          },
        })
        const stored = await tx.user.findUnique({ where: { id: userId }, select: { frozenDays: true } })
        await tx.user.update({
          where: { id: userId },
          data: {
            streak: result.streak.streak,
            streakFreezes: result.streak.freezes,
            frozenDays: [...(stored?.frozenDays ?? []), ...result.streak.frozenDays].slice(-FROZEN_DAYS_KEPT),
            lastStudyDate: result.dailyXpDate,
            xp: { increment: result.xpEarned },
            dailyXp: result.dailyXp,
            dailyXpDate: result.dailyXpDate,
          },
        })
        return {
          kind: round.kind ?? 'full',
          correct: result.correct,
          total: result.total,
          bestCombo: result.bestCombo,
          xpEarned: result.xpEarned,
          dailyCapReached: result.dailyCapReached,
          dailyGoal: result.dailyGoal,
          streak: result.streak.streak,
        }
      })
      return outcome ?? (await this.findRecorded(userId, roundId))
    } catch (error) {
      if (error instanceof InvalidCoordinateRoundError) throw new BadRequestException(error.message)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return this.findRecorded(userId, roundId)
      throw error
    }
  }

  // The answer of a send that lost the race to another one with the same roundId.
  private async findRecorded(userId: string, roundId: string): Promise<CoordinateRoundOutcome> {
    const recorded = await this.findRound(userId, roundId)
    if (!recorded) throw new ConflictException('This round could not be recorded.')
    return recorded
  }

  private async findRound(userId: string, roundId: string): Promise<CoordinateRoundOutcome | null> {
    const row = await this.prisma.coordinateRound.findUnique({ where: { userId_roundId: { userId, roundId } } })
    if (!row) return null
    const today = await this.progress.findToday(userId)
    return {
      kind: row.kind as CoordinateRoundKind,
      correct: row.correct,
      total: row.total,
      bestCombo: row.bestCombo,
      xpEarned: row.xpEarned,
      // The round paid less than it was worth only when the day's cap cut it.
      dailyCapReached: row.xpEarned < (row.kind === 'warmup' ? WARMUP_XP : coordinateXp(row.correct, row.bestCombo)),
      dailyGoal: today.dailyGoal,
      streak: today.streak,
    }
  }
}
