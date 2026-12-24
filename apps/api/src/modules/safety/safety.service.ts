import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { randomInt } from 'node:crypto'
import {
  AnswerSafetyDrill,
  BuildSafetyDrill,
  FROZEN_DAYS_KEPT,
  SafetyAnswerRefusedError,
  SafetyCardNotFoundError,
  gradeSafetyAnswer,
  isSafetyKind,
  levelFromXp,
  safetyKindFor,
  SAFETY_KINDS,
  type PuzzleResult,
  type SafetyAttemptOutcome,
  type SafetyCard,
  type SafetyDrill,
  type SafetyKind,
  type SafetyNext,
  type SafetyOverview,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { ChessBoardSafety } from '../../infrastructure/services/chess-board-safety.service'
import { PrismaSafetyDrillRepository } from '../../infrastructure/repositories/prisma-safety-drill.repository'
import { PrismaPuzzleRepository } from '../../infrastructure/repositories/prisma-puzzle.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { ProgressService } from '../progress/progress.service'

const SEED_RANGE = 2 ** 31
// The positions come from easy puzzles: the question is about loose pieces, not deep tactics.
const MAX_PUZZLE_RATING = 1500
// Puzzles read per query. Most pass for "win" (hanging-piece puzzles); "protect" and "threat"
// keep about one in three, so a batch this size almost always has one.
const CANDIDATES = 60
// Positions worked out per request, all kinds together (~10 ms each): a ceiling on the CPU one
// call can take, whatever the database holds.
export const SAFETY_BUILD_BUDGET = 60
// A due card that no longer makes a question (the puzzle or the rules changed) waits this long.
const BROKEN_CARD_DELAY_MS = 30 * 86_400_000
// Due cards looked at per request before giving up on them for a new position.
const DUE_LOOKED_AT = 5
// The "win" question reads the puzzles where the opponent just left a piece hanging.
const THEME_FOR: Record<SafetyKind, string | null> = { win: 'hangingPiece', protect: null, threat: null }

interface CandidateRow {
  id: string
  fen: string
  moves: string
}

@Injectable()
export class SafetyService {
  private readonly build: BuildSafetyDrill

  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
    private readonly board: ChessBoardSafety,
  ) {
    this.build = new BuildSafetyDrill(board)
  }

  async overview(userId: string, now: Date = new Date()): Promise<SafetyOverview> {
    const [total, due] = await Promise.all([
      this.prisma.safetyCard.count({ where: { userId } }),
      this.prisma.safetyCard.count({ where: { userId, nextReview: { lte: now } } }),
    ])
    return { total, due }
  }

  // A card due for review first (the oldest); with none due, a new position. Either way it is
  // marked as served: only a served card's answer counts.
  async next(userId: string, now: Date = new Date()): Promise<SafetyNext> {
    const due = await this.prisma.safetyCard.findMany({
      where: { userId, nextReview: { lte: now } },
      orderBy: [{ nextReview: 'asc' }, { createdAt: 'asc' }],
      take: DUE_LOOKED_AT,
      select: { id: true, kind: true, puzzle: { select: { fen: true, moves: true } } },
    })
    for (const row of due) {
      const built = isSafetyKind(row.kind) ? this.build.execute(row.kind, { fen: row.puzzle.fen, moves: row.puzzle.moves.split(' ') }) : null
      if (!built || 'rejected' in built) {
        // Put off, not deleted: its answers stay in the day's XP. Out of "due", it is not counted.
        await this.prisma.safetyCard.update({ where: { id: row.id }, data: { nextReview: new Date(now.getTime() + BROKEN_CARD_DELAY_MS) } })
        continue
      }
      const [, dueLeft] = await Promise.all([
        this.prisma.safetyCard.update({ where: { id: row.id }, data: { servedAt: now } }),
        this.prisma.safetyCard.count({ where: { userId, nextReview: { lte: now }, id: { not: row.id } } }),
      ])
      return { card: toCard(row.id, built.drill), dueLeft }
    }

    const cards = await this.prisma.safetyCard.count({ where: { userId } })
    const first = SAFETY_KINDS.indexOf(safetyKindFor(cards))
    const budget = { left: SAFETY_BUILD_BUDGET }
    for (let i = 0; i < SAFETY_KINDS.length && budget.left > 0; i++) {
      const kind = SAFETY_KINDS[(first + i) % SAFETY_KINDS.length]
      const found = await this.newDrill(userId, kind, budget)
      if (!found) continue
      const card = await this.prisma.safetyCard.upsert({
        where: { userId_puzzleId_kind: { userId, puzzleId: found.puzzleId, kind } },
        create: { userId, puzzleId: found.puzzleId, kind, nextReview: now, servedAt: now },
        update: { servedAt: now },
        select: { id: true },
      })
      return { card: toCard(card.id, found.drill), dueLeft: 0 }
    }
    return { card: null, dueLeft: 0 }
  }

  async attempt(userId: string, cardId: string, squares: string[], attemptId: string): Promise<SafetyAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, cardId)
    if (recorded) return recorded
    try {
      const outcome = await this.prisma.$transaction((tx) => this.recordAttempt(tx, userId, cardId, squares, attemptId), { timeout: 15_000 })
      return outcome ?? (await this.findRecorded(userId, attemptId, cardId))
    } catch (error) {
      if (error instanceof SafetyCardNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof SafetyAnswerRefusedError) throw new BadRequestException(error.message)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return this.findRecorded(userId, attemptId, cardId)
      throw error
    }
  }

  // A random batch of easy puzzles the student has no card of this kind for; the first that
  // makes a clear question wins.
  private async newDrill(userId: string, kind: SafetyKind, budget: { left: number }): Promise<{ puzzleId: string; drill: SafetyDrill } | null> {
    const theme = THEME_FOR[kind]
    const seed = randomInt(SEED_RANGE)
    const conditions = Prisma.join(
      [
        Prisma.sql`p.rating <= ${MAX_PUZZLE_RATING}`,
        Prisma.sql`NOT EXISTS (SELECT 1 FROM "SafetyCard" c WHERE c."userId" = ${userId} AND c."puzzleId" = p.id AND c.kind = ${kind})`,
        ...(theme ? [Prisma.sql`p.themes @> ARRAY[${theme}]::text[]`] : []),
      ],
      ' AND ',
    )
    for (const from of [seed, 0]) {
      if (budget.left <= 0) return null
      const rows = await this.prisma.$queryRaw<CandidateRow[]>`
        SELECT p.id, p.fen, p.moves FROM "Puzzle" p
        WHERE ${conditions} AND p.seed >= ${from}
        ORDER BY p.seed LIMIT ${Math.min(CANDIDATES, budget.left)}`
      for (const row of rows) {
        if (budget.left <= 0) return null
        budget.left--
        const built = this.build.execute(kind, { fen: row.fen, moves: row.moves.split(' ') })
        if ('drill' in built) return { puzzleId: row.id, drill: built.drill }
      }
    }
    return null
  }

  private async recordAttempt(tx: Prisma.TransactionClient, userId: string, cardId: string, squares: string[], attemptId: string): Promise<SafetyAttemptOutcome | null> {
    // Under a lock on the student's row, like a puzzle: two answers at once queue here.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    // Null: another send of the same answer got here first. The caller answers it after this
    // transaction: reading the day in here takes a second connection while holding the lock.
    if (await tx.safetyAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } }, select: { id: true } })) return null

    const result = await new AnswerSafetyDrill(new PrismaSafetyDrillRepository(tx), new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx), this.board).execute({
      userId,
      cardId,
      squares,
    })
    const stored = await tx.user.findUnique({ where: { id: userId }, select: { frozenDays: true } })

    // The attempt goes first: a concurrent send of the same answer fails on its unique index.
    await tx.safetyAttempt.create({ data: { userId, attemptId, cardId, result: result.result, quality: result.quality, xpEarned: result.xpEarned, squares } })
    await tx.safetyCard.update({
      where: { id: cardId },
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
      answer: result.drill.answer,
      missed: result.missed,
      extra: result.extra,
      pieces: result.drill.pieces,
      xpEarned: result.xpEarned,
      dailyCapReached: result.dailyCapReached,
      nextReview: result.sm2.nextReview.toISOString(),
      intervalDays: result.sm2.interval,
      dailyGoal: result.dailyGoal,
      streak: result.streak.streak,
      levelAfter: result.levelAfter,
    }
  }

  // The answer of a send that lost the race to another one with the same attemptId.
  private async findRecorded(userId: string, attemptId: string, cardId: string): Promise<SafetyAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, cardId)
    if (!recorded) throw new ConflictException('This attempt could not be recorded.')
    return recorded
  }

  // A resend answers what was recorded: the same grade, computed again from the same position.
  private async findAttempt(userId: string, attemptId: string, cardId: string): Promise<SafetyAttemptOutcome | null> {
    const row = await this.prisma.safetyAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
    if (!row) return null
    if (row.cardId !== cardId) throw new ConflictException('This attemptId was already used for another card.')
    const [today, user, card] = await Promise.all([
      this.progress.findToday(userId),
      this.prisma.user.findUnique({ where: { id: userId }, select: { xp: true } }),
      this.prisma.safetyCard.findUnique({ where: { id: cardId }, select: { kind: true, nextReview: true, interval: true, puzzle: { select: { fen: true, moves: true } } } }),
    ])
    const built = card && isSafetyKind(card.kind) ? this.build.execute(card.kind, { fen: card.puzzle.fen, moves: card.puzzle.moves.split(' ') }) : null
    const drill = built && 'drill' in built ? built.drill : null
    const grade = gradeSafetyAnswer(drill?.answer ?? [], row.squares)
    return {
      result: row.result as PuzzleResult,
      answer: drill?.answer ?? [],
      missed: grade.missed,
      extra: grade.extra,
      pieces: drill?.pieces ?? [],
      xpEarned: row.xpEarned,
      dailyCapReached: false,
      nextReview: (card?.nextReview ?? row.createdAt).toISOString(),
      intervalDays: card?.interval ?? 0,
      dailyGoal: today.dailyGoal,
      streak: today.streak,
      levelAfter: levelFromXp(user?.xp ?? 0),
    }
  }
}

function toCard(id: string, drill: SafetyDrill): SafetyCard {
  const { lastMove } = drill
  return {
    id,
    kind: drill.kind,
    fen: drill.fen,
    playerColor: drill.studentColor === 'w' ? 'white' : 'black',
    lastMove: lastMove ? { uci: lastMove.uci, san: lastMove.san, from: lastMove.from, to: lastMove.to } : null,
  }
}
