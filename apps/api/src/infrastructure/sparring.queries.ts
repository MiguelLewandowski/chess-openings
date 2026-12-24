import type { Prisma } from '@prisma/client'
import { MIN_STUDENT_MOVES_BEFORE_RESIGN, MIN_STUDENT_MOVES_FOR_XP, canOpenLesson, courseKeyOf, isUnaidedGame, mainLine, sparringOutcome, suggestOpponent, type OpponentLevel, type SparringCourse, type SparringEnding } from '@chess-openings/domain'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// The end of every lesson the student finished in a course they can still open (a paid course
// whose access was revoked drops out, as in the lesson page), by course: what the opponent picker
// offers. A card does not complete a lesson (same rule as findCompletedLessonIds).
export async function findSparringStarts(db: Prisma.TransactionClient, userId: string): Promise<SparringCourse[]> {
  const done = await db.userProgress.findMany({
    where: { userId, exercise: { cardKind: null, retiredAt: null, lesson: { opening: { isTutorial: false } } } },
    select: { exercise: { select: { lessonId: true } } },
  })
  const lessonIds = [...new Set(done.map((d) => d.exercise.lessonId))]
  if (lessonIds.length === 0) return []

  const [lessons, accesses] = await Promise.all([
    db.lesson.findMany({
      where: { id: { in: lessonIds } },
      select: {
        id: true,
        title: true,
        order: true,
        opening: {
          select: {
            name: true,
            slug: true,
            family: true,
            status: true,
            accessMode: true,
            freeLessonCount: true,
            lessons: { where: { retiredAt: null }, select: { id: true, order: true } },
          },
        },
        // The main practice of the lesson: the first one written, as everywhere else.
        exercises: {
          where: { type: 'PRACTICE', cardKind: null },
          orderBy: { id: 'asc' },
          take: 1,
          select: { initialFen: true, moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true } } },
        },
      },
      orderBy: [{ opening: { name: 'asc' } }, { order: 'asc' }],
    }),
    db.courseAccess.findMany({ where: { userId }, select: { course: true } }),
  ])
  const owned = new Set(accesses.map((a) => a.course))

  const courses = new Map<string, SparringCourse>()
  for (const lesson of lessons) {
    const { opening } = lesson
    const open = canOpenLesson({
      status: opening.status,
      accessMode: opening.accessMode,
      freeLessonCount: opening.freeLessonCount,
      lessons: opening.lessons,
      lessonId: lesson.id,
      hasAccess: owned.has(courseKeyOf(opening)),
    })
    const exercise = lesson.exercises[0]
    if (!open || !exercise) continue
    const line = mainLine(exercise.moves)
    const startFen = exercise.initialFen ?? STARTING_FEN
    const fen = line[line.length - 1]?.fen ?? startFen
    // The student is the side of the line's first move, unless the opponent opens it.
    const firstMover = startFen.split(' ')[1] === 'b' ? 'black' : 'white'
    const color = line[0]?.isOpponentResponse ? (firstMover === 'white' ? 'black' : 'white') : firstMover
    const course = courses.get(opening.slug) ?? { openingName: opening.name, openingSlug: opening.slug, starts: [] }
    course.starts.push({ lessonId: lesson.id, lessonTitle: lesson.title, order: lesson.order, fen, color })
    courses.set(opening.slug, course)
  }
  return [...courses.values()]
}

// Enough games to see a run of wins or losses, few enough to follow a student who got better.
const GAMES_FOR_LEVEL = 20

// The opponent to offer when a game starts without the picker.
export async function findSuggestedOpponent(db: Prisma.TransactionClient, userId: string): Promise<OpponentLevel> {
  const games = await db.sparringGame.findMany({
    where: { userId, ending: { not: 'ongoing' }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } },
    orderBy: { createdAt: 'desc' },
    take: GAMES_FOR_LEVEL,
    select: { level: true, startFen: true, moves: true, player: true, ending: true, hints: true, undos: true, evalShown: true },
  })
  return suggestOpponent(
    games.map((game) => ({
      level: game.level,
      outcome: sparringOutcome({ startFen: game.startFen, moveCount: game.moves.length, ending: game.ending as SparringEnding, player: game.player }),
      unaided: isUnaidedGame(game),
    })),
  )
}

// The two counters of the sparring achievements (see AchievementStats): the games that earn a mark
// (the same rule as earnsGameMark) and the reviews of full games.
export async function sparringCounts(db: Prisma.TransactionClient, userId: string): Promise<{ sparringGames: number; gameReviews: number }> {
  const [sparringGames, gameReviews] = await Promise.all([
    db.sparringGame.count({
      where: {
        userId,
        OR: [
          { ending: { notIn: ['ongoing', 'resigned'] }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } },
          { ending: 'resigned', studentMoves: { gte: MIN_STUDENT_MOVES_BEFORE_RESIGN } },
        ],
      },
    }),
    db.sparringGame.count({ where: { userId, reviewedAt: { not: null }, studentMoves: { gte: MIN_STUDENT_MOVES_FOR_XP } } }),
  ])
  return { sparringGames, gameReviews }
}
