import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  InvalidSparringGameError,
  RecordSparringGame,
  ReviewSparringGame,
  SparringGameNotFoundError,
  mainLine,
  reachedAchievements,
  type AchievementKey,
  type SparringCourse,
  type SparringPayout,
  type SparringReward,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { PrismaSparringGameRepository } from '../../infrastructure/repositories/prisma-sparring-game.repository'
import { SparringReplayerService } from '../../infrastructure/services/sparring-replayer.service'
import { sparringCounts } from '../../infrastructure/sparring-counts.query'
import { ProgressService } from '../progress/progress.service'
import type { RecordSparringGameDto } from './dto/sparring.dto'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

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
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
          const record = new RecordSparringGame(new PrismaSparringGameRepository(tx), new PrismaUserRepository(tx), this.replayer)
          const result = await record.execute({ userId, ...dto }, now)
          if (result.status === 'duplicate') return { counted: false, xpEarned: 0, reason: 'duplicate', newAchievements: [] }
          if (result.ending === 'ongoing') throw new BadRequestException('The game has not ended.')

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
            },
          })
          return this.pay(tx, userId, result)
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
            return { counted: false, xpEarned: 0, reason: result.verdict.reason, newAchievements: [] }
          }
          // A review past the daily limit is still a review done: it counts for the achievement.
          await tx.sparringGame.update({
            where: { userId_gameId: { userId, gameId } },
            data: { reviewedAt: now, reviewXp: result.verdict.xp },
          })
          return this.pay(tx, userId, result)
        },
        { timeout: 15_000 },
      )
      return { ...outcome, today: await this.progress.findToday(userId, now) }
    } catch (error) {
      if (error instanceof SparringGameNotFoundError) throw new NotFoundException(error.message)
      throw error
    }
  }

  // Adds the XP of the day and unlocks what the stored games now reach. The other counters are
  // left at zero: only what is reached now and was not stored before is new (see recordRun).
  private async pay(tx: Prisma.TransactionClient, userId: string, payout: SparringPayout): Promise<Omit<SparringReward, 'today'>> {
    const { verdict } = payout
    const [unlocked, counts] = await Promise.all([tx.userAchievement.findMany({ where: { userId }, select: { key: true } }), sparringCounts(tx, userId)])
    const before = new Set(unlocked.map((a) => a.key))
    const newAchievements: AchievementKey[] = reachedAchievements({
      lessonsCompleted: 0,
      streak: 0,
      perfectRuns: 0,
      goalsReached: verdict.counted && payout.dailyGoal.reached ? 1 : 0,
      coursesFinished: 0,
      level: payout.levelAfter.level,
      pomodoros: 0,
      ...counts,
    }).filter((key) => !before.has(key))

    if (verdict.counted) {
      await tx.user.update({
        where: { id: userId },
        data: { xp: { increment: verdict.xp }, dailyXp: payout.dailyXp, dailyXpDate: payout.dailyXpDate },
      })
    }
    await tx.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true })
    return { counted: verdict.counted, xpEarned: verdict.xp, reason: verdict.counted ? null : verdict.reason, newAchievements }
  }

  // Read side: the end of every lesson the student finished, so a game starts from a position
  // they know. A card does not complete a lesson (same rule as findCompletedLessonIds).
  async findStarts(userId: string): Promise<SparringCourse[]> {
    const done = await this.prisma.userProgress.findMany({
      where: { userId, exercise: { cardKind: null, lesson: { opening: { isTutorial: false } } } },
      select: { exercise: { select: { lessonId: true } } },
    })
    const lessonIds = [...new Set(done.map((d) => d.exercise.lessonId))]
    if (lessonIds.length === 0) return []

    const lessons = await this.prisma.lesson.findMany({
      where: { id: { in: lessonIds } },
      select: {
        id: true,
        title: true,
        order: true,
        opening: { select: { name: true, slug: true } },
        exercises: {
          where: { type: 'PRACTICE', cardKind: null },
          select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true } } },
          take: 1,
        },
      },
      orderBy: [{ opening: { name: 'asc' } }, { order: 'asc' }],
    })

    const courses = new Map<string, SparringCourse>()
    for (const lesson of lessons) {
      const exercise = lesson.exercises[0]
      if (!exercise) continue
      const line = mainLine(exercise.moves)
      const startFen = exercise.initialFen ?? STARTING_FEN
      const fen = line[line.length - 1]?.fen ?? startFen
      // The student is the side of the line's first move, unless the opponent opens it.
      const firstMover = startFen.split(' ')[1] === 'b' ? 'black' : 'white'
      const other = firstMover === 'white' ? 'black' : 'white'
      const color = line[0]?.isOpponentResponse ? other : firstMover
      const course = courses.get(lesson.opening.slug) ?? { openingName: lesson.opening.name, openingSlug: lesson.opening.slug, starts: [] }
      course.starts.push({ lessonId: lesson.id, lessonTitle: lesson.title, order: lesson.order, fen, color })
      courses.set(lesson.opening.slug, course)
    }
    return [...courses.values()]
  }
}

