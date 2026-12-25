import type { Prisma } from '@prisma/client'
import {
  canOpenLesson,
  courseKeyOf,
  earnsGameMark,
  isFullGame,
  ladderPlace,
  mainLine,
  opponentOf,
  playerStart,
  toLadderGame,
  type LadderPlace,
  type NextOpponent,
  type PlayerStart,
  type RecordedLadderGame,
  type SparringCourse,
} from '@chess-openings/domain'
import { LINE_LESSON } from './line-lesson.query'

const STARTING_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// The end of every line the student finished in a course they can still open (a paid course
// whose access was revoked drops out, as in the lesson page), by course: what the opponent picker
// offers. A card does not complete a lesson (same rule as findCompletedLessonIds).
export async function findSparringStarts(db: Prisma.TransactionClient, userId: string): Promise<SparringCourse[]> {
  const done = await db.userProgress.findMany({
    where: { userId, exercise: { cardKind: null, retiredAt: null, lesson: LINE_LESSON } },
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

export interface StoredGame extends RecordedLadderGame {
  reviewed: boolean
}

// Every game of the student against a bot, oldest first. The moves only counted, never loaded: the
// rules ask how many, not which.
export function findStoredGames(db: Prisma.TransactionClient, userId: string): Promise<StoredGame[]> {
  return db.$queryRaw<StoredGame[]>`
    SELECT "startFen", coalesce(cardinality("moves"), 0)::int AS "moveCount", "player", "level", "ending", "studentMoves",
      "hints", "undos", "evalShown", "lessonId", "reviewedAt" IS NOT NULL AS "reviewed"
    FROM "SparringGame" WHERE "userId" = ${userId} ORDER BY "createdAt", "id"`
}

async function findPlayerStart(db: Prisma.TransactionClient, userId: string): Promise<PlayerStart> {
  const done = (lesson: Prisma.LessonWhereInput) => db.userProgress.findFirst({ where: { userId, exercise: { cardKind: null, lesson } }, select: { id: true } })
  const [user, tutorial, opening] = await Promise.all([db.user.findUnique({ where: { id: userId }, select: { knowsMoves: true } }), done({ opening: { isTutorial: true } }), done(LINE_LESSON)])
  return playerStart({ knowsMoves: user?.knowsMoves != null, tutorialLessonDone: tutorial !== null, openingLessonDone: opening !== null })
}

// The student's place on the ladder, and the one before the latest game.
export async function findLadder(db: Prisma.TransactionClient, userId: string): Promise<{ place: LadderPlace; before: LadderPlace }> {
  const [stored, from] = await Promise.all([findStoredGames(db, userId), findPlayerStart(db, userId)])
  const games = stored.map(toLadderGame)
  return { place: ladderPlace(games, { from }), before: ladderPlace(games.slice(0, -1), { from }) }
}

// The game to offer: the student's place on the ladder, and who to play when it starts elsewhere
// (the end of a lesson, a puzzle), where nobody gives pieces away.
export async function findNextOpponent(db: Prisma.TransactionClient, userId: string): Promise<NextOpponent> {
  const { place: ladder } = await findLadder(db, userId)
  return { level: opponentOf(ladder.level) ?? ladder.level, ladder }
}

// The two counters of the sparring achievements (see AchievementStats).
export async function sparringCounts(db: Prisma.TransactionClient, userId: string): Promise<{ sparringGames: number; gameReviews: number }> {
  const games = await findStoredGames(db, userId)
  return { sparringGames: games.filter(earnsGameMark).length, gameReviews: games.filter((game) => game.reviewed && isFullGame(game)).length }
}
