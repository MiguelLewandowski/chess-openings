import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { randomInt } from 'node:crypto'
import {
  FinishPuzzleRush,
  InvalidRushScoreError,
  PuzzleAnswerRefusedError,
  RushRunRefusedError,
  puzzleBand,
  puzzleBands,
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
  puzzleTrains,
  PUZZLE_THEMES,
  PUZZLE_THEME_LEAVES_OUT,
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
  type PuzzleTheme,
  type ThemeStats,
} from '@chess-openings/domain'
import { visibleTo } from '../../infrastructure/course-visibility.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { PrismaPuzzleRepository } from '../../infrastructure/repositories/prisma-puzzle.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { streakColumns } from '../../infrastructure/streak.columns'
import { ProgressService } from '../progress/progress.service'
import { buildPuzzleTree } from './puzzle-tree'

const SEED_RANGE = 2 ** 31
// The puzzle of the day: the same for everyone, easy enough for a beginner, and well liked.
const DAILY_RATING = { min: 600, max: 1200 }
const DAILY_MIN_POPULARITY = 90
// Each widening of the band when it holds nothing new for the student; the last one is "any".
const WIDEN_STEPS = [0, 150, 400]
// Where a puzzle of a chosen theme was handed out from, as PuzzleServe keeps it.
const THEME_ORIGIN = 'theme:'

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
  // The puzzle the student has just left: it does not come back even when its answer was lost.
  after?: string
}

@Injectable()
export class PuzzleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
  ) {}

  // The next puzzle near the student's rating that they have not played, from the chosen source.
  // One already handed out and not answered comes back first: reloading is not a way to swap it.
  async next(userId: string, filter: NextPuzzleFilter): Promise<PuzzleNext> {
    const theme = filter.source === 'theme' ? knownTheme(filter.theme) : null
    const player = await this.player(userId)
    const origin = theme ? `${THEME_ORIGIN}${theme}` : filter.source
    const waiting = await this.waitingPuzzle(userId, origin)
    if (waiting && waiting.id !== filter.after && (!theme || puzzleTrains(theme, waiting.themes))) {
      await this.serve(userId, waiting.id, origin)
      return { puzzle: waiting, player }
    }

    const where: Prisma.Sql[] = [Prisma.sql`NOT EXISTS (SELECT 1 FROM "PuzzleAttempt" a WHERE a."userId" = ${userId} AND a."puzzleId" = p.id)`]
    if (filter.after) where.push(Prisma.sql`p.id <> ${filter.after}`)
    if (theme) {
      where.push(Prisma.sql`p.themes @> ARRAY[${theme}]::text[]`)
      const leftOut = PUZZLE_THEME_LEAVES_OUT[theme]
      if (leftOut) where.push(Prisma.sql`NOT p.themes @> ARRAY[${leftOut}]::text[]`)
    }
    if (filter.source === 'openings') {
      const tags = await this.studiedOpeningTags(userId)
      if (tags.length === 0) return { puzzle: null, player }
      where.push(Prisma.sql`p."openingTags" && ${tags}::text[]`)
    }

    let row: PuzzleRow | null = null
    for (const widen of WIDEN_STEPS) {
      const window = puzzleWindow(player.rating, widen)
      row = await this.pickInBands(where, window.min, window.max)
      if (row) break
    }
    row ??= await this.pick(where)
    const puzzle = row ? toCard(row) : null
    if (puzzle) await this.serve(userId, puzzle.id, origin)
    return { puzzle, player }
  }

  async daily(userId: string, now: Date = new Date()): Promise<PuzzleDaily | null> {
    const where = [Prisma.sql`p.popularity >= ${DAILY_MIN_POPULARITY}`]
    const row = await this.pickInBands(where, DAILY_RATING.min, DAILY_RATING.max, dailyPuzzleSeed(now))
    const puzzle = row ? toCard(row) : null
    if (!row || !puzzle) return null
    await this.serve(userId, puzzle.id, 'daily')
    const first = await this.prisma.puzzleAttempt.findFirst({
      where: { userId, puzzleId: row.id },
      orderBy: { createdAt: 'asc' },
      select: { result: true },
    })
    return { puzzle, result: (first?.result as PuzzleResult | undefined) ?? null }
  }

  // A quick run starts here: one puzzle per step of the ladder, in one query (a lateral pick per
  // step, inside its rating band and in the order of the random key), and the run is stored with
  // its start and the puzzles served, so the finish can be checked against them.
  async startRush(userId: string): Promise<PuzzleRushStart> {
    const [player, profile] = await Promise.all([this.player(userId), this.prisma.puzzleProfile.findUnique({ where: { userId }, select: { rushBest: true } })])
    const bands = rushLadder(player.rating).map(puzzleBand)
    const seeds = bands.map(() => randomInt(SEED_RANGE))
    const rows = await this.prisma.$queryRaw<PuzzleRow[]>`
      SELECT p.id, p."lichessId", p.fen, p.moves, p.rating, p.themes, p."openingTags"
      FROM unnest(${bands}::int[], ${seeds}::int[]) WITH ORDINALITY AS t(band, seed, ord)
      CROSS JOIN LATERAL (
        (SELECT * FROM "Puzzle" q WHERE q.band = t.band AND q.seed >= t.seed ORDER BY q.seed LIMIT 1)
        UNION ALL
        (SELECT * FROM "Puzzle" q WHERE q.band = t.band ORDER BY q.seed LIMIT 1)
        LIMIT 1
      ) p
      ORDER BY t.ord`
    const seen = new Set<string>()
    const puzzles = rows.filter((r) => !seen.has(r.id) && seen.add(r.id)).map(toCard).filter((c): c is PuzzleCard => c !== null)
    const run = await this.prisma.puzzleRushRun.create({ data: { userId, puzzleIds: puzzles.map((p) => p.id) }, select: { id: true } })
    return { runId: run.id, puzzles, best: profile?.rushBest ?? 0 }
  }

  // With an attemptId the call is idempotent, like a lesson practice: a resend returns the first
  // answer without paying again.
  async attempt(userId: string, puzzleId: string, run: PuzzleRun, attemptId: string, source: PuzzleSource): Promise<PuzzleAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, puzzleId)
    if (recorded) return recorded
    try {
      const outcome = await this.prisma.$transaction((tx) => this.recordAttempt(tx, userId, puzzleId, run, attemptId, source), { timeout: 15_000 })
      return outcome ?? (await this.findRecorded(userId, attemptId, puzzleId))
    } catch (error) {
      if (error instanceof PuzzleNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof PuzzleAnswerRefusedError) throw new BadRequestException(error.message)
      if (isUniqueViolation(error)) return this.findRecorded(userId, attemptId, puzzleId)
      throw error
    }
  }

  // Closes a run once: a resend of the same result answers what was recorded, without paying again.
  async finishRush(userId: string, runId: string, score: number): Promise<PuzzleRushOutcome> {
    const recorded = await this.findFinishedRun(userId, runId)
    if (recorded) return this.rushOutcome(userId, recorded)
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Under the student's lock, two sends of the same run queue here; the second sees it closed.
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
        const now = new Date()
        const result = await new FinishPuzzleRush(new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({ userId, runId, score }, now)
        await tx.puzzleRushRun.update({
          where: { id: runId },
          data: { finishedAt: now, score, best: result.best, newBest: result.newBest, xpEarned: result.xpEarned },
        })
        await tx.puzzleProfile.upsert({
          where: { userId },
          create: { userId, rating: PUZZLE_START_RATING, rushBest: result.best },
          update: { rushBest: result.best },
        })
        if (score > 0) {
          await tx.user.update({
            where: { id: userId },
            data: {
              ...streakColumns(result.streak),
              lastStudyDate: now,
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
      if (error instanceof RushRunRefusedError) {
        if (error.reason === 'unknown') throw new NotFoundException('Unknown quick run.')
        if (error.reason === 'closed') {
          const again = await this.findFinishedRun(userId, runId)
          if (again) return this.rushOutcome(userId, again)
        }
        throw new BadRequestException(error.message)
      }
      throw error
    }
  }

  private async findFinishedRun(userId: string, runId: string) {
    const run = await this.prisma.puzzleRushRun.findFirst({ where: { id: runId, userId, finishedAt: { not: null } } })
    if (!run || run.score === null || run.best === null || run.newBest === null) return null
    return { score: run.score, best: run.best, newBest: run.newBest, xpEarned: run.xpEarned }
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
    const solved = await this.prisma.puzzleAttempt.count({ where: { userId, result: 'solved', rated: true } })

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
  ): Promise<PuzzleAttemptOutcome | null> {
    // Under a lock on the student's row, like a lesson practice: two answers at once queue here.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    // Null: another send of the same answer got here first. The caller answers it after this
    // transaction: reading the day in here takes a second connection while holding the lock.
    if (await tx.puzzleAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } }, select: { id: true } })) return null

    const result = await new SolvePuzzle(new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({ userId, puzzleId, run })
    const [unlockedBefore, solvedBefore] = await Promise.all([
      tx.userAchievement.findMany({ where: { userId }, select: { key: true } }),
      tx.puzzleAttempt.count({ where: { userId, result: 'solved', rated: true } }),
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
      puzzlesSolved: solvedBefore + (result.rated && result.result === 'solved' ? 1 : 0),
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
        theme: source === 'theme' ? await servedTheme(tx, userId, puzzleId) : null,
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
        ...streakColumns(result.streak),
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
      dailyCapReached: result.dailyCapReached,
      comboBonus: result.comboBonus,
      solvedInARow: result.solvedInARow,
      dailyGoal: result.dailyGoal,
      streak: result.streak.streak,
      levelAfter: result.levelAfter,
      newAchievements,
    }
  }

  // The answer of a send that lost the race to another one with the same attemptId.
  private async findRecorded(userId: string, attemptId: string, puzzleId: string): Promise<PuzzleAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, puzzleId)
    if (!recorded) throw new ConflictException('This attempt could not be recorded.')
    return recorded
  }

  private async findAttempt(userId: string, attemptId: string, puzzleId: string): Promise<PuzzleAttemptOutcome | null> {
    const row = await this.prisma.puzzleAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } } })
    if (!row) return null
    if (row.puzzleId !== puzzleId) throw new ConflictException('This attemptId was already used for another puzzle.')
    const [today, user] = await Promise.all([this.progress.findToday(userId), this.prisma.user.findUnique({ where: { id: userId }, select: { xp: true } })])
    return {
      result: row.result as PuzzleResult,
      rated: row.rated,
      ratingBefore: row.ratingBefore,
      ratingAfter: row.ratingAfter,
      xpEarned: row.xpEarned,
      dailyCapReached: false,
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

  // A random puzzle of the rating window among those that pass `where`: per band of the window,
  // the first at or after the random key and the smallest (the wrap), both in the (band, seed)
  // index's order; the closest after the key wins, else the smallest. A band without a match
  // costs a walk of that band only, never of the table.
  private async pickInBands(where: Prisma.Sql[], min: number, max: number, seed: number = randomInt(SEED_RANGE)): Promise<PuzzleRow | null> {
    const conditions = Prisma.join([...where, Prisma.sql`p.rating BETWEEN ${min} AND ${max}`], ' AND ')
    const rows = await this.prisma.$queryRaw<(PuzzleRow & { seed: number })[]>`
      SELECT c.* FROM unnest(${puzzleBands(min, max)}::int[]) AS b(band)
      CROSS JOIN LATERAL (
        (SELECT p.id, p."lichessId", p.fen, p.moves, p.rating, p.themes, p."openingTags", p.seed
         FROM "Puzzle" p WHERE p.band = b.band AND p.seed >= ${seed} AND ${conditions} ORDER BY p.seed LIMIT 1)
        UNION ALL
        (SELECT p.id, p."lichessId", p.fen, p.moves, p.rating, p.themes, p."openingTags", p.seed
         FROM "Puzzle" p WHERE p.band = b.band AND p.seed < ${seed} AND ${conditions} ORDER BY p.seed LIMIT 1)
      ) c
      ORDER BY (c.seed >= ${seed}) DESC, c.seed LIMIT 1`
    return rows[0] ?? null
  }

  // The last puzzle handed out from this origin, if the student has not answered it.
  private async waitingPuzzle(userId: string, origin: string): Promise<PuzzleCard | null> {
    const last = await this.prisma.puzzleServe.findFirst({ where: { userId, source: origin }, orderBy: { servedAt: 'desc' }, select: { puzzle: true } })
    if (!last) return null
    const answered = await this.prisma.puzzleAttempt.findFirst({ where: { userId, puzzleId: last.puzzle.id }, select: { id: true } })
    return answered ? null : toCard(last.puzzle)
  }

  // Only an answer to a puzzle the API handed out counts (see judgePuzzleAnswer).
  private async serve(userId: string, puzzleId: string, source: string): Promise<void> {
    const servedAt = new Date()
    await this.prisma.puzzleServe.upsert({
      where: { userId_puzzleId: { userId, puzzleId } },
      create: { userId, puzzleId, servedAt, source },
      update: { servedAt, source },
    })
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
      where: { AND: await visibleTo(this.prisma, userId), isTutorial: false, lessons: { some: { exercises: { some: { progress: { some: { userId } } } } } } },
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

function knownTheme(theme: string | undefined): PuzzleTheme {
  if (!theme || !isPuzzleTheme(theme)) throw new BadRequestException(`Unknown theme. Use one of: ${PUZZLE_THEMES.join(', ')}.`)
  return theme
}

// The theme the student was training, from what the API handed out rather than from the client.
async function servedTheme(tx: Prisma.TransactionClient, userId: string, puzzleId: string): Promise<string | null> {
  const serve = await tx.puzzleServe.findUnique({ where: { userId_puzzleId: { userId, puzzleId } }, select: { source: true } })
  return serve?.source?.startsWith(THEME_ORIGIN) ? serve.source.slice(THEME_ORIGIN.length) : null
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
