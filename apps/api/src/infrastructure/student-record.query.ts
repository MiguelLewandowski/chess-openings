import {
  PAWN_QUEEN,
  STARTING_FEN,
  familyNameOf,
  firstPromotion,
  isOwnMate,
  mainLine,
  puzzleStrength,
  strengthComparedAt,
  type MarkPosition,
  type MateMark,
  type MistakeMark,
  type PuzzleStrength,
  type QueenMark,
  type SparringEnding,
  type StudentRecord,
} from '@chess-openings/domain'
import { ChessWrapper } from './chess'
import type { ReviewScope } from './due-reviews.query'
import { LINE, sideOf } from './notebooks.query'
import type { PrismaService } from './prisma.service'

// The strength and the marks of the profile (see StudentMarks), read from what is already stored.
export async function findStudentRecord(prisma: PrismaService, userId: string, scope: ReviewScope, now: Date = new Date()): Promise<StudentRecord> {
  const [strength, queen, mistake, mate] = await Promise.all([
    findStrength(prisma, userId, now),
    findFirstQueen(prisma, userId, scope),
    findFirstMistakeSolved(prisma, userId),
    findFirstMate(prisma, userId),
  ])
  return { strength, marks: { queen, mistake, mate } }
}

async function findStrength(prisma: PrismaService, userId: string, now: Date): Promise<PuzzleStrength> {
  const old = { userId, rated: true, createdAt: { lte: strengthComparedAt(now) } }
  const [player, ratedAttempts, last] = await Promise.all([
    prisma.puzzleProfile.findUnique({ where: { userId }, select: { rating: true, ratedAttempts: true } }),
    prisma.puzzleAttempt.count({ where: old }),
    prisma.puzzleAttempt.findFirst({ where: old, orderBy: { createdAt: 'desc' }, select: { ratingAfter: true } }),
  ])
  return puzzleStrength(player, last && { ratedAttempts, rating: last.ratingAfter })
}

// The lessons the student can no longer open leave their queens out, as in the day's walks.
async function findFirstQueen(prisma: PrismaService, userId: string, scope: ReviewScope): Promise<QueenMark | null> {
  const queens = await prisma.userProgress.findMany({
    where: { userId, rank: PAWN_QUEEN, exercise: { ...LINE, lessonId: { notIn: [...scope.lockedLessonIds] } } },
    select: { exerciseId: true },
    orderBy: [{ exercise: { lesson: { opening: { name: 'asc' } } } }, { exercise: { lesson: { order: 'asc' } } }],
  })
  if (queens.length === 0) return null
  const steps = await prisma.practiceSubmission.findMany({
    where: { userId, exerciseId: { in: queens.map((q) => q.exerciseId) } },
    select: { exerciseId: true, rank: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const first = firstPromotion(steps.map(({ createdAt, ...step }) => ({ ...step, at: createdAt })))
  const exercise = await prisma.exercise.findUnique({
    where: { id: first?.exerciseId ?? queens[0].exerciseId },
    select: {
      initialFen: true,
      moves: { select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true }, orderBy: { id: 'asc' } },
      lesson: { select: { id: true, title: true, opening: { select: { name: true, language: true } } } },
    },
  })
  if (!exercise) return null
  const { lesson, initialFen } = exercise
  const line = mainLine(exercise.moves)
  const last: (typeof line)[number] | undefined = line[line.length - 1]
  const played = last && ChessWrapper.playMove(line[line.length - 2]?.fen ?? initialFen ?? STARTING_FEN, last.san)
  return {
    at: first?.at.toISOString() ?? null,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    name: familyNameOf(lesson.opening.name),
    language: lesson.opening.language,
    position: {
      fen: last?.fen ?? initialFen ?? STARTING_FEN,
      side: sideOf({ initialFen, moves: line }),
      move: played ? { from: played.moveDetails.from, to: played.moveDetails.to } : null,
    },
  }
}

async function findFirstMistakeSolved(prisma: PrismaService, userId: string): Promise<MistakeMark | null> {
  const attempt = await prisma.gameMistakeAttempt.findFirst({
    where: { userId, result: 'solved' },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, mistake: { select: { fen: true, playedSan: true, bestSan: true, bestMove: true } } },
  })
  if (!attempt) return null
  const { fen, playedSan, bestSan, bestMove } = attempt.mistake
  return {
    at: attempt.createdAt.toISOString(),
    played: playedSan,
    best: bestSan,
    // The board after the right move: what they found.
    position: { ...positionAfter(fen, [bestMove]), side: fen.split(' ')[1] === 'b' ? 'black' : 'white' },
  }
}

async function findFirstMate(prisma: PrismaService, userId: string): Promise<MateMark | null> {
  const games = await prisma.sparringGame.findMany({
    where: { userId, ending: 'checkmate' },
    orderBy: { createdAt: 'asc' },
    select: { startFen: true, moves: true, player: true, level: true, ending: true, studentMoves: true, hints: true, undos: true, evalShown: true, createdAt: true },
  })
  const game = games.find(({ moves, ending, ...rest }) => isOwnMate({ ...rest, ending: ending as SparringEnding, moveCount: moves.length }))
  if (!game) return null
  return {
    at: game.createdAt.toISOString(),
    level: game.level,
    position: { ...positionAfter(game.startFen, game.moves), side: game.player === 'black' ? 'black' : 'white' },
  }
}

// Replays UCI moves; stops at the last one that could be played.
function positionAfter(startFen: string, moves: readonly string[]): Pick<MarkPosition, 'fen' | 'move'> {
  let fen = startFen
  let move: MarkPosition['move'] = null
  for (const uci of moves) {
    const next = { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined }
    const played = ChessWrapper.playMove(fen, next)
    if (!played) break
    fen = played.newFen
    move = { from: next.from, to: next.to }
  }
  return { fen, move }
}
