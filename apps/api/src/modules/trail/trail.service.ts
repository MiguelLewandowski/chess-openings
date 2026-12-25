import { Injectable } from '@nestjs/common'
import {
  AnswerKnowsMoves,
  BEGINNER_TRAIL,
  MIN_STUDENT_MOVES_FOR_XP,
  TRAIL_BLOCK_SINCE,
  TRAIL_COURSES,
  TRAIL_PUZZLE_THEMES,
  beginnerTrailProgress,
  toKnowsMoves,
  trailBotGame,
  type KnowsMoves,
  type RecordedBotGame,
  type TrailFacts,
  type TrailOptions,
  type TrailProgress,
} from '@chess-openings/domain'
import { PUBLISHED } from '../../infrastructure/course-visibility.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaTrailAnswerRepository } from '../../infrastructure/repositories/prisma-trail-answer.repository'

// A read (CQRS-lite): gathers what the student already did and lets the domain lay the trail.
@Injectable()
export class TrailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly answers: PrismaTrailAnswerRepository,
  ) {}

  async progress(userId: string, options: TrailOptions = {}): Promise<TrailProgress> {
    const [facts, user] = await Promise.all([this.facts(userId), this.prisma.user.findUnique({ where: { id: userId }, select: { knowsMoves: true } })])
    return beginnerTrailProgress(facts, BEGINNER_TRAIL, { ...options, knowsMoves: toKnowsMoves(user?.knowsMoves) })
  }

  async answerKnowsMoves(userId: string, answer: KnowsMoves): Promise<void> {
    await new AnswerKnowsMoves(this.answers).execute(userId, answer)
  }

  private async facts(userId: string): Promise<TrailFacts> {
    const [trailLessons, doneLessonRows, puzzleAnswers, safetySolved, coordinateRounds, mistakesSolved, gamesReviewed, games] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { retiredAt: null, opening: { ...PUBLISHED, slug: { in: [...TRAIL_COURSES] } } },
        select: { id: true, order: true, sourceKey: true, opening: { select: { slug: true } } },
      }),
      // A lesson is done once its main exercise has progress (the rule of findCompletedLessonIds).
      this.prisma.userProgress.findMany({
        where: { userId, exercise: { cardKind: null } },
        select: { exercise: { select: { lessonId: true, lesson: { select: { opening: { select: { isTutorial: true } } } } } } },
      }),
      this.prisma.puzzleAttempt.findMany({
        where: { userId, puzzle: { themes: { hasSome: [...TRAIL_PUZZLE_THEMES] } } },
        orderBy: { createdAt: 'asc' },
        select: { puzzleId: true, result: true, createdAt: true, puzzle: { select: { themes: true } } },
      }),
      this.prisma.safetyAttempt.count({ where: { userId, result: 'solved' } }),
      this.prisma.coordinateRound.count({ where: { userId } }),
      this.prisma.gameMistakeAttempt.count({ where: { userId, result: 'solved' } }),
      this.prisma.sparringGame.count({ where: { userId, reviewedAt: { not: null }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } } }),
      // The moves only counted, never loaded: the trail needs how many, not which.
      this.prisma.$queryRaw<RecordedBotGame[]>`
        SELECT "startFen", coalesce(cardinality("moves"), 0)::int AS "moveCount", "player", "level", "ending", "studentMoves", "hints", "undos", "evalShown"
        FROM "SparringGame" WHERE "userId" = ${userId}`,
    ])

    const done = new Set(doneLessonRows.map((r) => r.exercise.lessonId))
    const openingLessons = new Set(doneLessonRows.filter((r) => !r.exercise.lesson.opening.isTutorial).map((r) => r.exercise.lessonId))

    const answersByTheme: Record<string, boolean[]> = {}
    const solvedBefore: Record<string, number> = {}
    const answered = new Set<string>()
    const solvedOnce = new Set<string>()
    for (const { puzzleId, result, createdAt, puzzle } of puzzleAnswers) {
      const right = result === 'solved'
      const first = !answered.has(puzzleId)
      const counts = right && createdAt < TRAIL_BLOCK_SINCE && !solvedOnce.has(puzzleId)
      for (const theme of puzzle.themes) {
        if (first) (answersByTheme[theme] ??= []).push(right)
        if (counts) solvedBefore[theme] = (solvedBefore[theme] ?? 0) + 1
      }
      answered.add(puzzleId)
      if (counts) solvedOnce.add(puzzleId)
    }

    const botGames = games.flatMap((game) => trailBotGame(game) ?? [])

    return {
      lessons: trailLessons.map((l) => ({ course: l.opening.slug, key: l.sourceKey, order: l.order, id: l.id, completed: done.has(l.id) })),
      answersByTheme,
      solvedBefore,
      safetySolved,
      coordinateRounds,
      botGames,
      openingLessonsDone: openingLessons.size,
      mistakesSolved,
      gamesReviewed,
    }
  }
}
