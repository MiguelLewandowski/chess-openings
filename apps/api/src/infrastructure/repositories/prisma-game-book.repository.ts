import { Injectable } from '@nestjs/common'
import { bookMovesOf, parseMoveAlternatives, type BookLesson, type IGameBookRepository } from '@chess-openings/domain'
import { PUBLISHED } from '../course-visibility.query'
import { findReviewScope } from '../due-reviews.query'
import { PrismaService } from '../prisma.service'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

@Injectable()
export class PrismaGameBookRepository implements IGameBookRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findLessons(userId: string, side: 'white' | 'black'): Promise<BookLesson[]> {
    // Only the active path of each family, as in the reviews: another path has other moves.
    const { paths, lockedLessonIds } = await findReviewScope(this.prisma, userId)
    const main = { type: 'PRACTICE' as const, cardKind: null, retiredAt: null }
    const exercises = await this.prisma.exercise.findMany({
      where: {
        ...main,
        lesson: {
          retiredAt: null,
          opening: {
            ...PUBLISHED,
            isTutorial: false,
            OR: [{ family: null }, ...paths.map(({ family, style }) => ({ family, style }))],
            lessons: { some: { exercises: { some: { ...main, progress: { some: { userId } } } } } },
          },
        },
      },
      select: {
        id: true,
        initialFen: true,
        lesson: { select: { id: true, order: true } },
        progress: { where: { userId }, select: { id: true } },
        moves: { orderBy: { id: 'asc' }, select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, alternatives: true } },
      },
    })
    return exercises.flatMap(({ id, initialFen, lesson, progress, moves }) => {
      const startFen = initialFen ?? STARTING_FEN
      const first = moves.find((m) => m.parentId === null)
      if (!first) return []
      const firstMover = startFen.split(' ')[1] === 'b' ? 'black' : 'white'
      const student = first.isOpponentResponse ? (firstMover === 'white' ? 'black' : 'white') : firstMover
      if (student !== side) return []
      const open = !lockedLessonIds.has(lesson.id)
      const tree = moves.map((m) => ({ ...m, also: parseMoveAlternatives(m.alternatives)?.also ?? [] }))
      return [{ exerciseId: id, order: lesson.order, studied: open && progress.length > 0, open, moves: bookMovesOf(startFen, tree) }]
    })
  }

  async findNextReview(userId: string, exerciseId: string): Promise<Date | null> {
    const row = await this.prisma.userProgress.findUnique({ where: { userId_exerciseId: { userId, exerciseId } }, select: { nextReview: true } })
    return row?.nextReview ?? null
  }

  async countBroughtBack(userId: string): Promise<number> {
    return this.prisma.userProgress.count({ where: { userId, leftBookAt: { not: null } } })
  }

  // Plain SQL: a game is not a practice of the line, so `updatedAt` stays.
  async bringBack(userId: string, { exerciseId, nextReview }: { exerciseId: string; nextReview: Date }, moves: { played: string; book: string }, now: Date): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE "UserProgress"
      SET "nextReview" = ${nextReview}, "leftBookPlayed" = ${moves.played}, "leftBookMove" = ${moves.book}, "leftBookAt" = ${now}
      WHERE "userId" = ${userId} AND "exerciseId" = ${exerciseId}`
  }
}
