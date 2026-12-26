import type { Prisma } from '@prisma/client'
import { Chess } from 'chess.js'
import { buildRepertoire, familyNameOf, isStillOwn, positionKey, type OwnMove, type PieceColor, type ReadyMove, type RepertoireCard } from '@chess-openings/domain'
import { findStudiedLines } from './studied-lines.query'

export interface StudentRepertoire {
  answers: Readonly<Record<PieceColor, Map<string, ReadyMove>>>
  // The name of each course that answers something, by its id.
  courseNames: ReadonlyMap<string, string>
}

export const courseNameOf = ({ name, family }: { name: string; family: string | null }) => (family ? familyNameOf(name) : name)

// What the student answers now: read from their courses each time, plus the moves they chose.
export async function findStudentRepertoire(prisma: Prisma.TransactionClient, userId: string): Promise<StudentRepertoire> {
  const [lines, starts, own] = await Promise.all([findStudiedLines(prisma, userId), courseStarts(prisma, userId), prisma.repertoireMove.findMany({ where: { userId } })])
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

export interface OwnMoveCard extends RepertoireCard {
  nextReview: Date
}

// The moves the student chose and still plays, the longest due first, as practice, the menu, the
// dashboard and the reminder count them. One a course of theirs teaches now is left to its lesson.
// `until`: only those due by then.
export async function findOwnMoves(prisma: Prisma.TransactionClient, userId: string, until?: Date): Promise<OwnMoveCard[]> {
  const rows = await prisma.repertoireMove.findMany({
    where: { userId, ...(until && { nextReview: { lte: until } }) },
    // Moves of one line come one after the other.
    orderBy: [{ nextReview: 'asc' }, { color: 'asc' }, { line: 'asc' }],
    select: { id: true, color: true, positionKey: true, line: true, san: true, nextReview: true },
  })
  if (rows.length === 0) return []
  const { answers } = await findStudentRepertoire(prisma, userId)
  return rows.flatMap(({ positionKey: key, color: side, line: played, ...move }) => {
    const color: PieceColor = side === 'black' ? 'black' : 'white'
    const line = played === '' ? [] : played.split(' ')
    return isStillOwn({ id: move.id, key }, wayTo(line, color), answers[color]) ? [{ ...move, color, line }] : []
  })
}

// The student's own moves in the line, each with the position it was played in.
function wayTo(line: readonly string[], color: PieceColor): { key: string; san: string }[] {
  const game = new Chess()
  return line.flatMap((san, ply) => {
    const key = positionKey(game.fen())
    game.move(san)
    return (ply % 2 === 0) === (color === 'white') ? [{ key, san }] : []
  })
}

async function courseStarts(prisma: Prisma.TransactionClient, userId: string): Promise<Map<string, Date>> {
  const rows = await prisma.$queryRaw<{ openingId: string; startedAt: Date }[]>`
    SELECT l."openingId", min(s."createdAt") AS "startedAt"
    FROM "PracticeSubmission" s
    JOIN "Exercise" e ON e.id = s."exerciseId"
    JOIN "Lesson" l ON l.id = e."lessonId"
    WHERE s."userId" = ${userId}
    GROUP BY l."openingId"`
  return new Map(rows.map((row) => [row.openingId, row.startedAt]))
}
