import { Injectable } from '@nestjs/common'
import { positionKey, STARTING_FEN, type Language, type TaughtBy } from '@chess-openings/domain'
import { CatalogCache } from './catalog.cache'
import { PUBLISHED } from './course-visibility.query'
import { findLockedLessonIds } from './lesson-access.query'
import { LINE_LESSON } from './line-lesson.query'
import { PrismaService } from './prisma.service'
import { courseNameOf } from './student-repertoire.query'

type LessonMove = Omit<TaughtBy, 'locked'> & { san: string; language: Language }

@Injectable()
export class RepertoireQuery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogCache,
  ) {}

  // The lessons on sale or free that answer a position, one for each move. A course of another
  // language is left out: the page would send the student to a lesson they cannot read.
  async lessonsAnswering(key: string, { userId, language }: { userId?: string; language: Language }): Promise<Map<string, TaughtBy>> {
    // The same for everybody and read by visitors without an account, so it stays in memory.
    const [book, locked] = await Promise.all([this.catalog.remember('lesson-moves', () => this.readLessonMoves()), this.lockedLessons(userId)])
    const taught = new Map<string, TaughtBy>()
    for (const { san, language: written, ...answer } of book.get(key) ?? []) {
      if (written !== language) continue
      const lesson = { ...answer, locked: locked.has(answer.lessonId) }
      const known = taught.get(san)
      if (!known || (known.locked && !lesson.locked)) taught.set(san, lesson)
    }
    return taught
  }

  // What every published lesson plays for the student, by position.
  private async readLessonMoves(): Promise<ReadonlyMap<string, LessonMove[]>> {
    const moves = await this.prisma.move.findMany({
      where: {
        isOpponentResponse: false,
        exercise: { type: 'PRACTICE', cardKind: null, retiredAt: null, lesson: { AND: LINE_LESSON, retiredAt: null, opening: PUBLISHED } },
      },
      select: {
        san: true,
        parentId: true,
        parent: { select: { fen: true } },
        exerciseId: true,
        exercise: { select: { initialFen: true, lesson: { select: { id: true, title: true, opening: { select: { name: true, slug: true, family: true, language: true } } } } } },
      },
      orderBy: [{ exercise: { lesson: { order: 'asc' } } }, { id: 'asc' }],
    })
    const book = new Map<string, LessonMove[]>()
    const seen = new Set<string>()
    for (const { san, parentId, parent, exerciseId, exercise } of moves) {
      // The first child is the book's move; the others are asides (see bookMovesOf).
      const at = `${exerciseId}/${parentId}`
      if (seen.has(at)) continue
      seen.add(at)
      const { id, title, opening } = exercise.lesson
      const key = positionKey(parent?.fen ?? exercise.initialFen ?? STARTING_FEN)
      const answer = { san, language: opening.language, lessonId: id, title, courseName: courseNameOf(opening), courseSlug: opening.slug }
      book.set(key, [...(book.get(key) ?? []), answer])
    }
    return book
  }

  private async lockedLessons(userId: string | undefined): Promise<ReadonlySet<string>> {
    // No account holds the empty id: a visitor opens what is free for everybody.
    return findLockedLessonIds(this.prisma, userId ?? '')
  }
}
