import { Injectable } from '@nestjs/common'
import {
  TRAIL_COURSES,
  TRAIL_PUZZLE_THEMES,
  beginnerTrailProgress,
  sparringOutcome,
  type SparringEnding,
  type TrailFacts,
  type TrailProgress,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'

// A read (CQRS-lite): gathers what the student already did and lets the domain lay the trail.
@Injectable()
export class TrailService {
  constructor(private readonly prisma: PrismaService) {}

  async progress(userId: string): Promise<TrailProgress> {
    return beginnerTrailProgress(await this.facts(userId))
  }

  private async facts(userId: string): Promise<TrailFacts> {
    const [trailLessons, doneLessonRows, solvedPuzzles, safetySolved, mistakesSolved, games] = await Promise.all([
      this.prisma.lesson.findMany({
        where: { opening: { slug: { in: [...TRAIL_COURSES] } } },
        select: { id: true, order: true, opening: { select: { slug: true } } },
      }),
      // A lesson is done once its main exercise has progress (the rule of findCompletedLessonIds).
      this.prisma.userProgress.findMany({
        where: { userId, exercise: { cardKind: null } },
        select: { exercise: { select: { lessonId: true, lesson: { select: { opening: { select: { isTutorial: true } } } } } } },
      }),
      this.prisma.puzzleAttempt.findMany({
        where: { userId, result: 'solved', puzzle: { themes: { hasSome: [...TRAIL_PUZZLE_THEMES] } } },
        distinct: ['puzzleId'],
        select: { puzzle: { select: { themes: true } } },
      }),
      this.prisma.safetyAttempt.count({ where: { userId, result: 'solved' } }),
      this.prisma.gameMistakeAttempt.count({ where: { userId, result: 'solved' } }),
      this.prisma.sparringGame.findMany({
        where: { userId },
        select: { startFen: true, moves: true, player: true, level: true, ending: true },
      }),
    ])

    const done = new Set(doneLessonRows.map((r) => r.exercise.lessonId))
    const openingLessons = new Set(doneLessonRows.filter((r) => !r.exercise.lesson.opening.isTutorial).map((r) => r.exercise.lessonId))

    const solvedByTheme: Record<string, number> = {}
    for (const { puzzle } of solvedPuzzles) {
      for (const theme of puzzle.themes) solvedByTheme[theme] = (solvedByTheme[theme] ?? 0) + 1
    }

    const botGames = games.flatMap((game) => {
      const outcome = sparringOutcome({ ...game, ending: game.ending as SparringEnding })
      return outcome ? [{ level: game.level, won: outcome === 'win' }] : []
    })

    return {
      lessons: trailLessons.map((l) => ({ course: l.opening.slug, order: l.order, id: l.id, completed: done.has(l.id) })),
      solvedByTheme,
      safetySolved,
      botGames,
      openingLessonsDone: openingLessons.size,
      mistakesSolved,
    }
  }
}
