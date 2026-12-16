import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { randomInt } from 'node:crypto'
import {
  FinishPuzzleRush,
  InvalidRushScoreError,
  PUZZLE_START_RATING,
  PuzzleNotFoundError,
  SolvePuzzle,
  dailyPuzzleSeed,
  levelFromXp,
  lichessOpeningTags,
  puzzleThemeDashboard,
  puzzleWindow,
  reachedAchievements,
  rushLadder,
  isPuzzleTheme,
  PUZZLE_THEMES,
  type AchievementKey,
  type PuzzleAttemptOutcome,
  type PuzzleCard,
  type PuzzleDaily,
  type PuzzleNext,
  type PuzzleOverview,
  type PuzzlePlayerSummary,
  type PuzzleResult,
  type PuzzleRun,
  type PuzzleRushOutcome,
  type PuzzleRushStart,
  type PuzzleSource,
  type ThemeStats,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaPuzzleRepository } from '../../infrastructure/repositories/prisma-puzzle.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { ProgressService } from '../progress/progress.service'
import { buildPuzzleTree } from './puzzle-tree'

const SEED_RANGE = 2 ** 31
// Days saved by a streak freeze kept on the user (as ProgressService does).
const FROZEN_DAYS_KEPT = 14
// The puzzle of the day: the same for everyone, easy enough for a beginner, and well liked.
const DAILY_RATING = { min: 600, max: 1200 }
const DAILY_MIN_POPULARITY = 90
// Each widening of the band when it holds nothing new for the student; the last one is "any".
const WIDEN_STEPS = [0, 150, 400]

interface PuzzleRow {
  id: string
  lichessId: string
  fen: string
  moves: string
  rating: number
  themes: string[]
  openingTags: string[]
}

export interface NextPuzzleFilter {
  source: PuzzleSource
  theme?: string
}

@Injectable()
export class PuzzleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
  ) {}

  // The next puzzle near the student's rating that they have not played, from the chosen source.
  async next(userId: string, filter: NextPuzzleFilter): Promise<PuzzleNext> {
    if (filter.source === 'theme' && (!filter.theme || !isPuzzleTheme(filter.theme))) {
      throw new BadRequestException(`Unknown theme. Use one of: ${PUZZLE_THEMES.join(', ')}.`)
    }
    const player = await this.player(userId)
    const where: Prisma.Sql[] = [Prisma.sql`NOT EXISTS (SELECT 1 FROM "PuzzleAttempt" a WHERE a."userId" = ${userId} AND a."puzzleId" = p.id)`]
    if (filter.source === 'theme' && filter.theme) where.push(Prisma.sql`p.themes @> ARRAY[${filter.theme}]::text[]`)
    if (filter.source === 'openings') {
      const tags = await this.studiedOpeningTags(userId)
      if (tags.length === 0) return { puzzle: null, player }
      where.push(Prisma.sql`p."openingTags" && ${tags}::text[]`)
    }

    for (const widen of WIDEN_STEPS) {
      const window = puzzleWindow(player.rating, widen)
      const row = await this.pick([...where, Prisma.sql`p.rating BETWEEN ${window.min} AND ${window.max}`])
      if (row) return { puzzle: toCard(row), player }
    }
    const row = await this.pick(where)
    return { puzzle: row ? toCard(row) : null, player }
  }

  async daily(userId: string, now: Date = new Date()): Promise<PuzzleDaily | null> {
    const seed = dailyPuzzleSeed(now)
    const where = [
      Prisma.sql`p.rating BETWEEN ${DAILY_RATING.min} AND ${DAILY_RATING.max}`,
      Prisma.sql`p.popularity >= ${DAILY_MIN_POPULARITY}`,
    ]
    const row = await this.pick(where, seed)
    const puzzle = row ? toCard(row) : null
    if (!row || !puzzle) return null
    const first = await this.prisma.puzzleAttempt.findFirst({
      where: { userId, puzzleId: row.id },
      orderBy: { createdAt: 'asc' },
      select: { result: true },
    })
    return { puzzle, result: (first?.result as PuzzleResult | undefined) ?? null }
  }

  // A quick run: one puzzle per step of the ladder, in one query (a lateral pick per step).
  async rush(userId: string): Promise<PuzzleRushStart> {
    const [player, profile] = await Promise.all([this.player(userId), this.prisma.puzzleProfile.findUnique({ where: { userId }, select: { rushBest: true } })])
    const targets = rushLadder(player.rating)
    const seeds = targets.map(() => randomInt(SEED_RANGE))
    const rows = await this.prisma.$queryRaw<PuzzleRow[]>`
      SELECT p.id, p."lichessId", p.fen, p.moves, p.rating, p.themes, p."openingTags"
      FROM unnest(${targets}::int[], ${seeds}::int[]) WITH ORDINALITY AS t(target, seed, ord)
      CROSS JOIN LATERAL (
        SELECT * FROM "Puzzle" q
        WHERE q.rating BETWEEN t.target - 40 AND t.target + 40
        -- The first at or after the step's random key, wrapping to the smallest one.
        ORDER BY (q.seed >= t.seed) DESC, q.seed LIMIT 1
      ) p
      ORDER BY t.ord`
    const seen = new Set<string>()
    const puzzles = rows.filter((r) => !seen.has(r.id) && seen.add(r.id)).map(toCard).filter((c): c is PuzzleCard => c !== null)
    return { puzzles, best: profile?.rushBest ?? 0 }
  }

  // With an attemptId the call is idempotent, like a lesson practice: a resend returns the first
  // answer without paying again.
  async attempt(userId: string, puzzleId: string, run: PuzzleRun, attemptId: string, source: PuzzleSource): Promise<PuzzleAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, puzzleId)
    if (recorded) return recorded
    try {
      return await this.prisma.$transaction((tx) => this.recordAttempt(tx, userId, puzzleId, run, attemptId, source), { timeout: 15_000 })
    } catch (error) {
      if (error instanceof PuzzleNotFoundError) throw new NotFoundException(error.message)
      if (isUniqueViolation(error)) {
        const again = await this.findAttempt(userId, attemptId, puzzleId)
        if (again) return again
      }
      throw error
    }
  }

  async finishRush(userId: string, score: number, attemptId: string): Promise<PuzzleRushOutcome> {
    const recorded = await this.prisma.puzzleRushRun.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
    if (recorded) return this.rushOutcome(userId, recorded)
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
        const result = await new FinishPuzzleRush(new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({ userId, score })
        await tx.puzzleRushRun.create({ data: { userId, attemptId, score, best: result.best, newBest: result.newBest, xpEarned: result.xpEarned } })
        await tx.puzzleProfile.upsert({
          where: { userId },
          create: { userId, rating: PUZZLE_START_RATING, rushBest: result.best },
          update: { rushBest: result.best },
        })
        if (score > 0) {
          const stored = await tx.user.findUnique({ where: { id: userId }, select: { frozenDays: true } })
          await tx.user.update({
            where: { id: userId },
            data: {
              streak: result.streak.streak,
              streakFreezes: result.streak.freezes,
              frozenDays: [...(stored?.frozenDays ?? []), ...result.streak.frozenDays].slice(-FROZEN_DAYS_KEPT),
              lastStudyDate: new Date(),
              xp: { increment: result.xpEarned },
              dailyXp: result.dailyXp,
              dailyXpDate: result.dailyXpDate,
            },
          })
        }
        return { score, best: result.best, newBest: result.newBest, xpEarned: result.xpEarned, dailyGoal: result.dailyGoal, streak: result.streak.streak }
      })
    } catch (error) {
      if (error instanceof InvalidRushScoreError) throw new BadRequestException(error.message)
      if (isUniqueViolation(error)) {
        const again = await this.prisma.puzzleRushRun.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
        if (again) return this.rushOutcome(userId, again)
      }
      throw error
    }
  }

  // The training page at a glance: rating, counts, the weak and strong themes, the openings.
  async overview(userId: string): Promise<PuzzleOverview> {
    const [player, profile, totals, themeRows, openings] = await Promise.all([
      this.player(userId),
      this.prisma.puzzleProfile.findUnique({ where: { userId }, select: { rushBest: true } }),
      this.prisma.$queryRaw<{ attempts: bigint; wins: bigint; average: number | null }[]>`
        SELECT count(*) AS attempts, count(*) FILTER (WHERE a.result = 'solved') AS wins, avg(p.rating)::float AS average
        FROM "PuzzleAttempt" a JOIN "Puzzle" p ON p.id = a."puzzleId"
        WHERE a."userId" = ${userId} AND a.rated`,
      this.prisma.$queryRaw<{ theme: string; attempts: bigint; wins: bigint; average: number }[]>`
        SELECT t.theme, count(*) AS attempts, count(*) FILTER (WHERE a.result = 'solved') AS wins, avg(p.rating)::float AS average
        FROM "PuzzleAttempt" a JOIN "Puzzle" p ON p.id = a."puzzleId", unnest(p.themes) AS t(theme)
        WHERE a."userId" = ${userId} AND a.rated AND t.theme = ANY(${[...PUZZLE_THEMES]}::text[])
        GROUP BY t.theme`,
      this.studiedOpenings(userId),
    ])
    const total = totals[0]
    const overall: ThemeStats = {
      theme: 'all',
      attempts: Number(total?.attempts ?? 0),
      firstTryWins: Number(total?.wins ?? 0),
      averagePuzzleRating: total?.average ?? 0,
    }
    const stats: ThemeStats[] = themeRows.map((r) => ({ theme: r.theme, attempts: Number(r.attempts), firstTryWins: Number(r.wins), averagePuzzleRating: r.average }))
    const solved = await this.prisma.puzzleAttempt.count({ where: { userId, result: 'solved' } })

    const openingCounts = await Promise.all(
      openings.map(async (name) => {
        const tags = lichessOpeningTags(name)
        if (tags.length === 0) return { name, puzzles: 0 }
        const [{ count }] = await this.prisma.$queryRaw<{ count: bigint }[]>`SELECT count(*) FROM "Puzzle" WHERE "openingTags" && ${tags}::text[]`
        return { name, puzzles: Number(count) }
      }),
    )

    return {
      player,
      solved,
      attempts: overall.attempts,
      rushBest: profile?.rushBest ?? 0,
      dashboard: puzzleThemeDashboard(stats, overall),
      openings: openingCounts.filter((o) => o.puzzles > 0),
    }
  }

  private async recordAttempt(
    tx: Prisma.TransactionClient,
    userId: string,
    puzzleId: string,
    run: PuzzleRun,
    attemptId: string,
    source: PuzzleSource,
  ): Promise<PuzzleAttemptOutcome> {
    // Under a lock on the student's row, like a lesson practice: two answers at once queue here.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    const recorded = await this.findAttempt(userId, attemptId, puzzleId, tx)
    if (recorded) return recorded

    const result = await new SolvePuzzle(new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({ userId, puzzleId, run })
    const [unlockedBefore, solvedBefore, stored] = await Promise.all([
      tx.userAchievement.findMany({ where: { userId }, select: { key: true } }),
      tx.puzzleAttempt.count({ where: { userId, result: 'solved' } }),
      tx.user.findUnique({ where: { id: userId }, select: { frozenDays: true } }),
    ])
    const before = new Set(unlockedBefore.map((a) => a.key))
    const newAchievements: AchievementKey[] = reachedAchievements({
      lessonsCompleted: 0,
      streak: result.streak.streak,
      perfectRuns: 0,
      goalsReached: result.dailyGoal.reached ? 1 : 0,
      coursesFinished: 0,
      level: result.levelAfter.level,
      pomodoros: 0,
      sparringGames: 0,
      gameReviews: 0,
      puzzlesSolved: solvedBefore + (result.result === 'solved' ? 1 : 0),
    }).filter((key) => !before.has(key))

    // The attempt goes first: a concurrent send of the same answer fails on its unique index
    // before touching the rating or the XP.
    await tx.puzzleAttempt.create({
      data: {
        userId,
        attemptId,
        puzzleId,
        result: result.result,
        rated: result.rated,
        ratingBefore: result.ratingBefore,
        ratingAfter: result.ratingAfter,
        xpEarned: result.xpEarned,
        comboBonus: result.comboBonus,
        solvedInARow: result.solvedInARow,
        source,
      },
    })
    await tx.puzzleProfile.upsert({
      where: { userId },
      create: { userId, rating: result.player.rating, ratedAttempts: result.player.ratedAttempts },
      update: { rating: result.player.rating, ratedAttempts: result.player.ratedAttempts },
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
    await tx.userAchievement.createMany({ data: newAchievements.map((key) => ({ userId, key })), skipDuplicates: true })

    return {
      result: result.result,
      rated: result.rated,
      ratingBefore: result.ratingBefore,
      ratingAfter: result.ratingAfter,
      xpEarned: result.xpEarned,
      comboBonus: result.comboBonus,
      solvedInARow: result.solvedInARow,
      dailyGoal: result.dailyGoal,
      streak: result.streak.streak,
      levelAfter: result.levelAfter,
      newAchievements,
    }
  }

  private async findAttempt(userId: string, attemptId: string, puzzleId: string, db: Prisma.TransactionClient = this.prisma): Promise<PuzzleAttemptOutcome | null> {
    const row = await db.puzzleAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
    if (!row) return null
    if (row.puzzleId !== puzzleId) throw new ConflictException('This attemptId was already used for another puzzle.')
    const [today, user] = await Promise.all([this.progress.findToday(userId), db.user.findUnique({ where: { id: userId }, select: { xp: true } })])
    return {
      result: row.result as PuzzleResult,
      rated: row.rated,
      ratingBefore: row.ratingBefore,
      ratingAfter: row.ratingAfter,
      xpEarned: row.xpEarned,
      comboBonus: row.comboBonus,
      solvedInARow: row.solvedInARow,
      dailyGoal: today.dailyGoal,
      streak: today.streak,
      levelAfter: levelFromXp(user?.xp ?? 0),
      newAchievements: [],
    }
  }

  private async rushOutcome(userId: string, row: { score: number; best: number; newBest: boolean; xpEarned: number }): Promise<PuzzleRushOutcome> {
    const today = await this.progress.findToday(userId)
    return { score: row.score, best: row.best, newBest: row.newBest, xpEarned: row.xpEarned, dailyGoal: today.dailyGoal, streak: today.streak }
  }

  private async player(userId: string): Promise<PuzzlePlayerSummary> {
    const [user, profile] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
      this.prisma.puzzleProfile.findUnique({ where: { userId }, select: { rating: true, ratedAttempts: true } }),
    ])
    if (!user) throw new UnauthorizedException('User not found.')
    return profile ?? { rating: PUZZLE_START_RATING, ratedAttempts: 0 }
  }

  // A random puzzle among those that pass `where`: the first at or after a random key, wrapping
  // to the smallest key when none is after it. Uses the seed index, not ORDER BY random().
  private async pick(where: Prisma.Sql[], seed: number = randomInt(SEED_RANGE)): Promise<PuzzleRow | null> {
    const conditions = where.length ? Prisma.join(where, ' AND ') : Prisma.sql`TRUE`
    for (const from of [seed, 0]) {
      const rows = await this.prisma.$queryRaw<PuzzleRow[]>`
        SELECT p.id, p."lichessId", p.fen, p.moves, p.rating, p.themes, p."openingTags"
        FROM "Puzzle" p
        WHERE ${conditions} AND p.seed >= ${from}
        ORDER BY p.seed LIMIT 1`
      if (rows[0]) return rows[0]
    }
    return null
  }

  // The courses the student has practiced, by name.
  private async studiedOpenings(userId: string): Promise<string[]> {
    const openings = await this.prisma.opening.findMany({
      where: { isTutorial: false, lessons: { some: { exercises: { some: { progress: { some: { userId } } } } } } },
      select: { name: true },
    })
    // The paths of one family ("Abertura do Bispo — Tático") share its puzzles: list it once.
    return [...new Set(openings.map((o) => o.name.split(' — ')[0].trim()))]
  }

  private async studiedOpeningTags(userId: string): Promise<string[]> {
    const names = await this.studiedOpenings(userId)
    return [...new Set(names.flatMap(lichessOpeningTags))]
  }
}

function toCard(row: PuzzleRow): PuzzleCard | null {
  const tree = buildPuzzleTree(row.fen, row.moves.split(' '))
  if (!tree) return null
  return {
    id: row.id,
    lichessId: row.lichessId,
    fen: row.fen,
    moves: tree.moves,
    playerColor: tree.playerColor,
    rating: row.rating,
    themes: row.themes,
    openingTags: row.openingTags,
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}
