import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  InvalidSparringGameError,
  RecordSparringGame,
  ReviewSparringGame,
  SparringGameNotFoundError,
  reachedAchievements,
  trailBotGame,
  type AchievementKey,
  type GameHelp,
  type OpponentLevel,
  type SparringCourse,
  type SparringPayout,
  type StreakAdvance,
  type SparringReward,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { PrismaSparringGameRepository } from '../../infrastructure/repositories/prisma-sparring-game.repository'
import { SparringReplayerService } from '../../infrastructure/services/sparring-replayer.service'
import { findSparringStarts, findSuggestedOpponent, sparringCounts } from '../../infrastructure/sparring.queries'
import { streakColumns } from '../../infrastructure/streak.columns'
import { ProgressService } from '../progress/progress.service'
import type { RecordSparringGameDto } from './dto/sparring.dto'

@Injectable()
export class SparringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly replayer: SparringReplayerService,
    private readonly progress: ProgressService,
  ) {}

  // Under a lock on the student's row, like a practice run or a pomodoro: two sends of the same
  // game queue here, and the second finds the first and pays nothing.
  async recordGame(userId: string, dto: RecordSparringGameDto): Promise<SparringReward> {
    const now = new Date()
    try {
      const outcome = await this.prisma.$transaction(
        async (tx): Promise<Omit<SparringReward, 'today'>> => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
          const record = new RecordSparringGame(new PrismaSparringGameRepository(tx), new PrismaUserRepository(tx), this.replayer)
          const result = await record.execute({ userId, ...dto }, now)
          if (result.status === 'duplicate') return { counted: false, xpEarned: 0, reason: 'duplicate', newAchievements: [], countsForTrail: false }
          if (result.ending === 'ongoing') throw new BadRequestException('The game has not ended.')

          const help: GameHelp = { hints: dto.hints ?? null, undos: dto.undos ?? null, evalShown: dto.evalShown ?? null }
          await tx.sparringGame.create({
            data: {
              userId,
              gameId: dto.gameId,
              startFen: dto.startFen,
              moves: dto.moves,
              player: dto.player,
              level: dto.level ?? null,
              ending: result.ending,
              studentMoves: result.studentMoves,
              xpEarned: result.verdict.xp,
              hints: help.hints,
              undos: help.undos,
              evalShown: help.evalShown,
              // A lesson that no longer exists is no reason to lose the game.
              lessonId: dto.lessonId ? ((await tx.lesson.findUnique({ where: { id: dto.lessonId }, select: { id: true } }))?.id ?? null) : null,
            },
          })
          const counted = trailBotGame({
            startFen: dto.startFen,
            moveCount: dto.moves.length,
            player: dto.player,
            level: dto.level ?? null,
            ending: result.ending,
            studentMoves: result.studentMoves,
            ...help,
          })
          return { ...(await this.pay(tx, userId, result, now)), countsForTrail: counted !== null }
        },
        { timeout: 15_000 },
      )
      return { ...outcome, today: await this.progress.findToday(userId, now) }
    } catch (error) {
      if (error instanceof InvalidSparringGameError) throw new BadRequestException(error.message)
      throw error
    }
  }

  async reviewGame(userId: string, gameId: string): Promise<SparringReward> {
    const now = new Date()
    try {
      const outcome = await this.prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
          const review = new ReviewSparringGame(new PrismaSparringGameRepository(tx), new PrismaUserRepository(tx))
          const result = await review.execute({ userId, gameId }, now)
          if (!result.verdict.counted && result.verdict.reason === 'already-reviewed') {
            return { counted: false, xpEarned: 0, reason: result.verdict.reason, newAchievements: [], countsForTrail: false }
          }
          // A review past the daily limit is still a review done: it counts for the achievement.
          await tx.sparringGame.update({
            where: { userId_gameId: { userId, gameId } },
            data: { reviewedAt: now, reviewXp: result.verdict.xp },
          })
          // A review is not a game: the trail counted (or not) the game when it was recorded.
          return { ...(await this.pay(tx, userId, result, now, result.streak)), countsForTrail: false }
        },
        { timeout: 15_000 },
      )
      return { ...outcome, today: await this.progress.findToday(userId, now) }
    } catch (error) {
      if (error instanceof SparringGameNotFoundError) throw new NotFoundException(error.message)
      throw error
    }
  }

  // Adds the XP of the day (and the study day, which only a review gives) and unlocks what the stored games now reach. The other counters are
  // left at zero: only what is reached now and was not stored before is new (see recordRun).
  private async pay(
    tx: Prisma.TransactionClient,
    userId: string,
    payout: SparringPayout,
    now: Date,
    streak: StreakAdvance | null = null,
  ): Promise<Omit<SparringReward, 'today' | 'countsForTrail'>> {
    const { verdict } = payout
    const [unlocked, counts] = await Promise.all([tx.userAchievement.findMany({ where: { userId }, select: { key: true } }), sparringCounts(tx, userId)])
    const before = new Set(unlocked.map((a) => a.key))
    const newAchievements: AchievementKey[] = reachedAchievements({
      lessonsCompleted: 0,
      streak: streak?.streak ?? 0,
      perfectRuns: 0,
      goalsReached: verdict.counted && payout.dailyGoal.reached ? 1 : 0,
      coursesFinished: 0,
      level: payout.levelAfter.level,
      pomodoros: 0,
      puzzlesSolved: 0,
      ...counts,
    }).filter((key) => !before.has(key))

    if (verdict.counted) {
      await tx.user.update({
        where: { id: userId },
        data: { xp: { increment: verdict.xp }, dailyXp: payout.dailyXp, dailyXpDate: payout.dailyXpDate },
      })
    }
    if (streak) await tx.user.update({ where: { id: userId }, data: { ...streakColumns(streak), lastStudyDate: now } })
    await tx.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true })
    return { counted: verdict.counted, xpEarned: verdict.xp, reason: verdict.counted ? null : verdict.reason, newAchievements }
  }

  // Read side: where a game can start (see findSparringStarts).
  findStarts(userId: string): Promise<SparringCourse[]> {
    return findSparringStarts(this.prisma, userId)
  }

  async suggestedOpponent(userId: string): Promise<{ level: OpponentLevel }> {
    return { level: await findSuggestedOpponent(this.prisma, userId) }
  }
}

