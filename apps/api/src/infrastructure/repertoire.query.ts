import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import {
  buildRepertoire,
  familyNameOf,
  isStartingPosition,
  type Language,
  type OwnMove,
  type PieceColor,
  type ReadyMove,
  type TaughtBy,
} from '@chess-openings/domain'
import { PUBLISHED } from './course-visibility.query'
import { findLockedLessonIds } from './lesson-access.query'
import { LINE_LESSON } from './line-lesson.query'
import { PrismaService } from './prisma.service'
import { findStudiedLines } from './studied-lines.query'

export interface StudentRepertoire {
  answers: Readonly<Record<PieceColor, Map<string, ReadyMove>>>
  // The name of each course that answers something, by its id.
  courseNames: ReadonlyMap<string, string>
}

const courseNameOf = ({ name, family }: { name: string; family: string | null }) => (family ? familyNameOf(name) : name)

@Injectable()
export class RepertoireQuery {
  constructor(private readonly prisma: PrismaService) {}

  // What the student answers now: read from their courses each time, plus the moves they chose.
  async ofStudent(userId: string): Promise<StudentRepertoire> {
    const [lines, starts, own] = await Promise.all([findStudiedLines(this.prisma, userId), this.courseStarts(userId), this.prisma.repertoireMove.findMany({ where: { userId } })])
    const side = (color: PieceColor) =>
      buildRepertoire(
        lines
          .filter((line) => line.side === color && line.open)
          .map((line) => ({
            course: line.opening.id,
            // A course studied before the practices were kept is as old as it gets.
            startedAt: starts.get(line.opening.id) ?? new Date(0),
            order: line.order,
            lessonId: line.lesson.id,
            moves: line.moves,
          })),
        own.filter((move) => move.color === color).map((move): OwnMove => ({ id: move.id, key: move.positionKey, next: move.nextKey, san: move.san, chosenAt: move.chosenAt })),
      )
    return {
      answers: { white: side('white'), black: side('black') },
      courseNames: new Map(lines.map(({ opening }) => [opening.id, courseNameOf(opening)])),
    }
  }

  // The lessons on sale or free that answer a position, one for each move. A course of another
  // language is left out: the page would send the student to a lesson they cannot read.
  async lessonsAnswering(key: string, { userId, language }: { userId?: string; language: Language }): Promise<Map<string, TaughtBy>> {
    const [moves, locked] = await Promise.all([this.bookMovesAt(key, language), this.lockedLessons(userId)])
    const taught = new Map<string, TaughtBy>()
    for (const { san, exercise } of moves) {
      const { id, title, opening } = exercise.lesson
      const lesson = { lessonId: id, title, courseName: courseNameOf(opening), courseSlug: opening.slug, locked: locked.has(id) }
      const known = taught.get(san)
      if (!known || (known.locked && !lesson.locked)) taught.set(san, lesson)
    }
    return taught
  }

  private async bookMovesAt(key: string, language: Language) {
    // The position is the one after the previous move or, for the first move of a line, where it starts.
    const starts = [{ initialFen: { startsWith: key } }, ...(isStartingPosition(key) ? [{ initialFen: null }] : [])]
    const before: Prisma.MoveWhereInput = { OR: [{ parent: { fen: { startsWith: `${key} ` } } }, { parentId: null, exercise: { OR: starts } }] }
    const moves = await this.prisma.move.findMany({
      where: {
        ...before,
        isOpponentResponse: false,
        exercise: {
          type: 'PRACTICE',
          cardKind: null,
          retiredAt: null,
          lesson: { AND: LINE_LESSON, retiredAt: null, opening: { ...PUBLISHED, language } },
        },
      },
      select: {
        san: true,
        parentId: true,
        exerciseId: true,
        exercise: { select: { lesson: { select: { id: true, title: true, opening: { select: { name: true, slug: true, family: true } } } } } },
      },
      orderBy: [{ exercise: { lesson: { order: 'asc' } } }, { id: 'asc' }],
    })
    // The first child is the book's move; the others are asides (see bookMovesOf).
    const seen = new Set<string>()
    return moves.filter(({ exerciseId, parentId }) => {
      const at = `${exerciseId}/${parentId}`
      return !seen.has(at) && seen.add(at)
    })
  }

  private async lockedLessons(userId: string | undefined): Promise<ReadonlySet<string>> {
    // No account holds the empty id: a visitor opens what is free for everybody.
    return findLockedLessonIds(this.prisma, userId ?? '')
  }

  private async courseStarts(userId: string): Promise<Map<string, Date>> {
    const rows = await this.prisma.$queryRaw<{ openingId: string; startedAt: Date }[]>`
      SELECT l."openingId", min(s."createdAt") AS "startedAt"
      FROM "PracticeSubmission" s
      JOIN "Exercise" e ON e.id = s."exerciseId"
      JOIN "Lesson" l ON l.id = e."lessonId"
      WHERE s."userId" = ${userId}
      GROUP BY l."openingId"`
    return new Map(rows.map((row) => [row.openingId, row.startedAt]))
  }
}
