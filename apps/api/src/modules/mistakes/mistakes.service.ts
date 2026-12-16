import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  GameMistakeAnswerRefusedError,
  GameMistakeNotFoundError,
  GameSourceUnavailableError,
  LoadMistakeGames,
  PlayerNotFoundError,
  PracticeGameMistake,
  SaveGameMistakes,
  isGameMistakeKind,
  levelFromXp,
  type FoundGameMistake,
  type GameMistakeAttemptOutcome,
  type GameMistakeCard,
  type GameMistakeKind,
  type GameMistakeNext,
  type GameMistakeOverview,
  type GameMistakePiece,
  type GamePlatform,
  type MistakeGames,
  type PuzzleResult,
  type PuzzleRun,
  type SavedGameMistakes,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { LichessGamesSource } from '../../infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../../infrastructure/services/chesscom-games.source'
import { ChessGamePositions } from '../../infrastructure/services/chess-game-positions.service'
import { PrismaGameMistakeRepository } from '../../infrastructure/repositories/prisma-game-mistake.repository'
import { PrismaPuzzleRepository } from '../../infrastructure/repositories/prisma-puzzle.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { ProgressService } from '../progress/progress.service'

// Days saved by a streak freeze kept on the user (as ProgressService does).
const FROZEN_DAYS_KEPT = 14

const CARD_SELECT = {
  id: true,
  fen: true,
  bestMove: true,
  bestSan: true,
  playedSan: true,
  kind: true,
  piece: true,
  gameUrl: true,
  platform: true,
  ply: true,
} as const

type CardRow = Prisma.GameMistakeGetPayload<{ select: typeof CARD_SELECT }>

@Injectable()
export class MistakesService {
  private readonly loadGames: LoadMistakeGames
  private readonly saveMistakes: SaveGameMistakes

  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
    lichess: LichessGamesSource,
    chesscom: ChessComGamesSource,
    positions: ChessGamePositions,
    mistakes: PrismaGameMistakeRepository,
  ) {
    const sources = { lichess, chesscom }
    this.loadGames = new LoadMistakeGames(sources)
    this.saveMistakes = new SaveGameMistakes(sources, positions, mistakes)
  }

  async games(platform: GamePlatform, username: string, gaveUp?: () => boolean): Promise<MistakeGames> {
    return this.fromPlatform(() => this.loadGames.execute(platform, username, gaveUp))
  }

  async save(userId: string, platform: GamePlatform, username: string, found: FoundGameMistake[]): Promise<SavedGameMistakes> {
    return this.fromPlatform(() => this.saveMistakes.execute({ userId, platform, username, found }))
  }

  async overview(userId: string, now: Date = new Date()): Promise<GameMistakeOverview> {
    const [byKind, due] = await Promise.all([
      this.prisma.gameMistake.groupBy({ by: ['kind'], where: { userId }, _count: { _all: true } }),
      this.prisma.gameMistake.count({ where: { userId, nextReview: { lte: now } } }),
    ])
    const counts = byKind
      .filter((row): row is typeof row & { kind: GameMistakeKind } => isGameMistakeKind(row.kind))
      .map((row) => ({ kind: row.kind, count: row._count._all }))
      .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind))
    return { total: counts.reduce((sum, c) => sum + c.count, 0), due, byKind: counts }
  }

  // The card due the longest, marked as served (only a served card's answer counts).
  async next(userId: string, now: Date = new Date()): Promise<GameMistakeNext> {
    const row = await this.prisma.gameMistake.findFirst({
      where: { userId, nextReview: { lte: now } },
      orderBy: [{ nextReview: 'asc' }, { createdAt: 'asc' }],
      select: CARD_SELECT,
    })
    if (!row) return { card: null, dueLeft: 0 }
    const [, dueLeft] = await Promise.all([
      this.prisma.gameMistake.update({ where: { id: row.id }, data: { servedAt: now } }),
      this.prisma.gameMistake.count({ where: { userId, nextReview: { lte: now }, id: { not: row.id } } }),
    ])
    return { card: toCard(row), dueLeft }
  }

  async attempt(userId: string, mistakeId: string, run: PuzzleRun, attemptId: string): Promise<GameMistakeAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, mistakeId)
    if (recorded) return recorded
    try {
      return await this.prisma.$transaction((tx) => this.recordAttempt(tx, userId, mistakeId, run, attemptId), { timeout: 15_000 })
    } catch (error) {
      if (error instanceof GameMistakeNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof GameMistakeAnswerRefusedError) throw new BadRequestException(error.message)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const again = await this.findAttempt(userId, attemptId, mistakeId)
        if (again) return again
      }
      throw error
    }
  }

  private async recordAttempt(tx: Prisma.TransactionClient, userId: string, mistakeId: string, run: PuzzleRun, attemptId: string): Promise<GameMistakeAttemptOutcome> {
    // Under a lock on the student's row, like a puzzle: two answers at once queue here.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    const recorded = await this.findAttempt(userId, attemptId, mistakeId, tx)
    if (recorded) return recorded

    const result = await new PracticeGameMistake(new PrismaGameMistakeRepository(tx), new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({
      userId,
      mistakeId,
      run,
    })
    const stored = await tx.user.findUnique({ where: { id: userId }, select: { frozenDays: true } })

    // The attempt goes first: a concurrent send of the same answer fails on its unique index.
    await tx.gameMistakeAttempt.create({ data: { userId, attemptId, mistakeId, result: result.result, quality: result.quality, xpEarned: result.xpEarned } })
    await tx.gameMistake.update({
      where: { id: mistakeId },
      data: {
        easinessFactor: result.sm2.easinessFactor,
        interval: result.sm2.interval,
        repetitions: result.sm2.repetitions,
        nextReview: result.sm2.nextReview,
        // One answer per serve: a second one needs the card handed out again.
        servedAt: null,
      },
    })
    await tx.user.update({
      where: { id: userId },
      data: {
        streak: result.streak.streak,
        streakFreezes: result.streak.freezes,
        frozenDays: [...(stored?.frozenDays ?? []), ...result.streak.frozenDays].slice(-FROZEN_DAYS_KEPT),
        lastStudyDate: result.dailyXpDate,
        xp: { increment: result.xpEarned },
        dailyXp: result.dailyXp,
        dailyXpDate: result.dailyXpDate,
      },
    })

    return {
      result: result.result,
      xpEarned: result.xpEarned,
      dailyCapReached: result.dailyCapReached,
      nextReview: result.sm2.nextReview.toISOString(),
      intervalDays: result.sm2.interval,
      dailyGoal: result.dailyGoal,
      streak: result.streak.streak,
      levelAfter: result.levelAfter,
    }
  }

  private async findAttempt(userId: string, attemptId: string, mistakeId: string, db: Prisma.TransactionClient = this.prisma): Promise<GameMistakeAttemptOutcome | null> {
    const row = await db.gameMistakeAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
    if (!row) return null
    if (row.mistakeId !== mistakeId) throw new ConflictException('This attemptId was already used for another card.')
    const [today, user, card] = await Promise.all([
      this.progress.findToday(userId),
      db.user.findUnique({ where: { id: userId }, select: { xp: true } }),
      db.gameMistake.findUnique({ where: { id: mistakeId }, select: { nextReview: true, interval: true } }),
    ])
    return {
      result: row.result as PuzzleResult,
      xpEarned: row.xpEarned,
      dailyCapReached: false,
      nextReview: (card?.nextReview ?? row.createdAt).toISOString(),
      intervalDays: card?.interval ?? 0,
      dailyGoal: today.dailyGoal,
      streak: today.streak,
      levelAfter: levelFromXp(user?.xp ?? 0),
    }
  }

  // Stable codes, as in the diagnosis: the web writes the message in the student's language.
  private async fromPlatform<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run()
    } catch (error) {
      if (error instanceof PlayerNotFoundError) throw new NotFoundException({ code: 'PLAYER_NOT_FOUND', message: 'Player not found.' })
      if (error instanceof GameSourceUnavailableError) {
        throw new ServiceUnavailableException({ code: 'SOURCE_UNAVAILABLE', message: 'The game source did not answer.', retryAfterSeconds: error.retryAfterSeconds })
      }
      throw error
    }
  }
}

function toCard(row: CardRow): GameMistakeCard {
  const fields = row.fen.split(' ')
  return {
    id: row.id,
    fen: row.fen,
    playerColor: fields[1] === 'b' ? 'black' : 'white',
    bestMove: row.bestMove,
    bestSan: row.bestSan,
    playedSan: row.playedSan,
    kind: isGameMistakeKind(row.kind) ? row.kind : 'inaccuracy',
    piece: (row.piece as GameMistakePiece | null) ?? null,
    gameUrl: row.gameUrl,
    platform: row.platform as GamePlatform,
    moveNumber: Number(fields[5]) || Math.floor(row.ply / 2) + 1,
  }
}
