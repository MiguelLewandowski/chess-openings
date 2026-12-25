import type { Prisma } from '@prisma/client'
import { bookMovesOf, parseMoveAlternatives, STARTING_FEN, type BookLesson } from '@chess-openings/domain'
import { PUBLISHED } from './course-visibility.query'
import { findReviewScope } from './due-reviews.query'
import { LINE_LESSON } from './line-lesson.query'

export interface StudiedLine extends BookLesson {
  side: 'white' | 'black'
  lesson: { id: string; title: string }
  opening: { id: string; name: string; slug: string; family: string | null }
}

const MAIN = { type: 'PRACTICE', cardKind: null, retiredAt: null } as const satisfies Prisma.ExerciseWhereInput

// Every line, played or not, of the opening courses the student studies: what a game is compared
// with and what their repertoire already answers.
export async function findStudiedLines(prisma: Prisma.TransactionClient, userId: string): Promise<StudiedLine[]> {
  // Only the active path of each family, as in the reviews: another path has other moves.
  const { paths, lockedLessonIds } = await findReviewScope(prisma, userId)
  const exercises = await prisma.exercise.findMany({
    where: {
      ...MAIN,
      lesson: {
        AND: LINE_LESSON,
        retiredAt: null,
        opening: {
          ...PUBLISHED,
          OR: [{ family: null }, ...paths.map(({ family, style }) => ({ family, style }))],
          lessons: { some: { ...LINE_LESSON, exercises: { some: { ...MAIN, progress: { some: { userId } } } } } },
        },
      },
    },
    select: {
      id: true,
      initialFen: true,
      lesson: { select: { id: true, title: true, order: true, opening: { select: { id: true, name: true, slug: true, family: true } } } },
      progress: { where: { userId }, select: { id: true } },
      moves: { orderBy: { id: 'asc' }, select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, alternatives: true } },
    },
  })
  return exercises.flatMap(({ id, initialFen, lesson: { opening, order, ...lesson }, progress, moves }) => {
    const startFen = initialFen ?? STARTING_FEN
    const first = moves.find((m) => m.parentId === null)
    if (!first) return []
    const firstMover = startFen.split(' ')[1] === 'b' ? 'black' : 'white'
    const side = first.isOpponentResponse ? (firstMover === 'white' ? 'black' : 'white') : firstMover
    const open = !lockedLessonIds.has(lesson.id)
    const tree = moves.map((m) => ({ ...m, also: parseMoveAlternatives(m.alternatives)?.also ?? [] }))
    return [{ exerciseId: id, order, studied: open && progress.length > 0, open, moves: bookMovesOf(startFen, tree), side, lesson, opening }]
  })
}
