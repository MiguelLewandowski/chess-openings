import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import {
  AnswerGap,
  BAND_DEPTH,
  DEFAULT_RATING_BAND,
  GAME_SPEEDS,
  PracticeRepertoireMove,
  RepertoireAnswerRefusedError,
  RepertoireMoveNotFoundError,
  RATING_BANDS,
  REPERTOIRE_GAMES,
  RepertoireMoveRefusedError,
  climbedGaps,
  dataVolume,
  isEssential,
  levelFromXp,
  offerAnswers,
  positionKey,
  readRating,
  readRepertoire,
  repeatedMoves,
  sideToOpen,
  studyDayStart,
  type GamePlatform,
  type IGameHistorySource,
  type KeptMove,
  type Language,
  type PieceColor,
  type PuzzleResult,
  type PuzzleRun,
  type RatingBand,
  type RatingBandSource,
  type ReadyMove,
  type RepertoireAttemptOutcome,
  type RepertoireClimb,
  type RepertoireGames,
  type RepertoireGapDetail,
  type RepertoireMoveSource,
  type RepertoireNext,
  type RepertoirePage,
  type RepertoireGap,
  type RepertoireReading,
  type RepertoireSide,
} from '@chess-openings/domain'
import { answeringForThePlatform } from '../../common/platform-errors'
import { cardColumns, cardOutcome, studentColumns } from '../../infrastructure/card-practice.columns'
import { PositionTableQuery, type BandFrequencies } from '../../infrastructure/position-table'
import { PrismaService } from '../../infrastructure/prisma.service'
import { RepertoireQuery } from '../../infrastructure/repertoire.query'
import { PrismaPuzzleRepository } from '../../infrastructure/repositories/prisma-puzzle.repository'
import { PrismaRepertoireRepository } from '../../infrastructure/repositories/prisma-repertoire.repository'
import { PrismaUserRepository } from '../../infrastructure/repositories/prisma-user.repository'
import { findOwnMoves, findStudentRepertoire, type StudentRepertoire } from '../../infrastructure/student-repertoire.query'
import { ChessComGamesSource } from '../../infrastructure/services/chesscom-games.source'
import { ChessGamePositions } from '../../infrastructure/services/chess-game-positions.service'
import { LichessGamesSource } from '../../infrastructure/services/lichess-games.source'
import { ProgressService } from '../progress/progress.service'

interface Reader {
  userId?: string
  language: Language
}

const NOTHING: StudentRepertoire = { answers: { white: new Map(), black: new Map() }, courseNames: new Map() }

@Injectable()
export class RepertoireService {
  private readonly answerGap: AnswerGap
  private readonly sources: Readonly<Record<GamePlatform, IGameHistorySource>>

  constructor(
    private readonly prisma: PrismaService,
    private readonly progress: ProgressService,
    private readonly table: PositionTableQuery,
    private readonly query: RepertoireQuery,
    private readonly positions: ChessGamePositions,
    repertoire: PrismaRepertoireRepository,
    lichess: LichessGamesSource,
    chesscom: ChessComGamesSource,
  ) {
    this.sources = { lichess, chesscom }
    this.answerGap = new AnswerGap(positions, repertoire)
  }

  // Without an account it is the repertoire of who has nothing yet.
  // `at`: the way to the hole to open on, SAN; the one worth an answer first when it is not one any more.
  async page({ band: asked, at, ...reader }: Reader & { band?: RatingBand; at?: string }, now: Date = new Date()): Promise<RepertoirePage> {
    const { userId } = reader
    const askedFor = at === undefined ? null : this.positions.replay(at.split(' '))
    const askedKey = askedFor && positionKey(askedFor.fen)
    const [student, repertoire, chosenToday] = await Promise.all([
      userId ? this.findBand(userId) : null,
      userId ? findStudentRepertoire(this.prisma, userId) : NOTHING,
      userId ? this.countChosen(userId, now) : 0,
    ])
    const band = asked ?? student?.ratingBand ?? DEFAULT_RATING_BAND
    const counted = await this.table.frequencies(band)
    const read = (color: PieceColor) => readRepertoire({ color, depth: BAND_DEPTH[band], frequencies: counted.positions, answers: repertoire.answers[color] })
    const [white, black] = [read('white'), read('black')]
    const gapOf = ({ gaps }: RepertoireReading) => gaps.find(({ key }) => key === askedKey) ?? gaps[0]
    const summary = (color: PieceColor, reading: RepertoireReading) => ({ started: repertoire.answers[color].size > 0, gap: gapOf(reading) })
    const side = (color: PieceColor, reading: RepertoireReading) => this.side(color, reading, gapOf(reading), { repertoire, counted, reader })
    return {
      band,
      bandSource: student?.ratingBandSource ?? null,
      side: sideToOpen({ white: summary('white', white), black: summary('black', black) }),
      white: await side('white', white),
      black: await side('black', black),
      chosenToday,
      readAt: counted.readAt?.toISOString() ?? null,
    }
  }

  private async side(
    color: PieceColor,
    reading: RepertoireReading,
    gap: RepertoireGap | undefined,
    { repertoire, counted, reader }: { repertoire: StudentRepertoire; counted: BandFrequencies; reader: Reader },
  ): Promise<RepertoireSide> {
    const answers = repertoire.answers[color]
    return {
      color,
      ready: [...reading.ready],
      essentialGaps: reading.gaps.filter(isEssential).length,
      started: answers.size > 0,
      gap: gap
        ? {
            line: [...gap.line],
            moveNumber: gap.moveNumber,
            reach: gap.reach,
            essential: isEssential(gap),
            games: gap.games,
            volume: dataVolume(gap.games),
            ...(await this.answersFor(gap.key, { line: gap.line, chosen: reading.chosen[gap.moveNumber], answers, courseNames: repertoire.courseNames, counted, reader })),
          }
        : null,
    }
  }

  // What to offer in a position, and everything known about the moves nobody offers.
  private async answersFor(
    key: string,
    context: {
      line: readonly string[]
      chosen: ReadonlyMap<string, string>
      answers: ReadonlyMap<string, ReadyMove>
      courseNames: ReadonlyMap<string, string>
      counted: BandFrequencies
      reader: Reader
    },
  ): Promise<Pick<RepertoireGapDetail, 'answers' | 'checked'>> {
    const { line, chosen, answers, courseNames, counted, reader } = context
    const [evaluated, lessons] = await Promise.all([this.table.answers([key]), this.query.lessonsAnswering(key, reader)])
    const here = this.positions.replay(line)
    if (!here) return { answers: [], checked: [] }

    const after = new Map(this.positions.movesFrom(here.fen).map((move) => [move.san, move.fen]))
    const known = new Map(evaluated.map((answer) => [answer.san, answer]))
    const position = counted.positions.get(key)
    const courseName = (at: string | undefined) => {
      const answer = at === undefined ? undefined : answers.get(at)
      return answer?.from === 'course' ? (courseNames.get(answer.course) ?? null) : null
    }
    const joins = (fen: string) => {
      const games = new Map(counted.positions.get(positionKey(fen))?.moves.map((move) => [move.san, move.games]))
      const [reply] = this.positions
        .movesFrom(fen)
        .filter((move) => answers.has(positionKey(move.fen)))
        .sort((a, b) => (games.get(b.san) ?? 0) - (games.get(a.san) ?? 0))
      return reply ? { san: reply.san, courseName: courseName(positionKey(reply.fen)) } : null
    }
    const candidates = [...new Set([...known.keys(), ...lessons.keys()])].flatMap((san) => {
      const fen = after.get(san)
      if (!fen) return []
      const taughtBy = lessons.get(san) ?? null
      const joined = joins(fen)
      return {
        san,
        share: position ? (position.moves.find((move) => move.san === san)?.games ?? 0) / position.games : 0,
        loss: known.get(san)?.loss ?? null,
        facts: [...(known.get(san)?.facts ?? [])],
        taughtBy,
        taught: taughtBy && (taughtBy.locked ? ('locked' as const) : ('open' as const)),
        setup: chosen.has(san),
        joined,
        joins: joined !== null,
      }
    })
    return {
      answers: offerAnswers(candidates).map(({ san, share, loss, facts, taughtBy, setup, joined }) => ({
        san,
        share,
        loss,
        facts,
        taughtBy,
        setup: setup ? { courseName: courseName(chosen.get(san)) } : null,
        joins: joined,
      })),
      checked: evaluated.map(({ san, loss, reply }) => ({ san, loss, reply })),
    }
  }

  private findBand(userId: string) {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { ratingBand: true, ratingBandSource: true } })
  }

  // The few new answers of a day. What the student already played before is not new to them.
  private countChosen(userId: string, now: Date): Promise<number> {
    return this.prisma.repertoireMove.count({ where: { userId, source: { not: 'GAMES' }, chosenAt: { gte: studyDayStart(now) } } })
  }

  async setBand(userId: string, band: RatingBand, source: RatingBandSource = 'CHOSEN'): Promise<{ band: RatingBand }> {
    await this.prisma.user.update({ where: { id: userId }, data: { ratingBand: band, ratingBandSource: source } })
    return { band }
  }

  async games(platform: GamePlatform, username: string, userId?: string): Promise<RepertoireGames> {
    const [history, student, { answers }] = await Promise.all([
      answeringForThePlatform(() => this.sources[platform].recentGames({ username, maxGames: REPERTOIRE_GAMES, speeds: [...GAME_SPEEDS] })),
      userId ? this.findBand(userId) : null,
      userId ? findStudentRepertoire(this.prisma, userId) : NOTHING,
    ])
    const rating = readRating(history.games, platform, student?.ratingBand ?? null)
    const depth = BAND_DEPTH[rating?.band ?? student?.ratingBand ?? DEFAULT_RATING_BAND]
    const repeated = repeatedMoves(
      history.games.map(({ playerColor, moves }) => ({ color: playerColor, plies: this.positions.plies(moves.slice(0, depth * 2)) })),
      answers,
      depth,
    )
    const keys = repeated.map(({ line }) => positionKey(this.positions.replay(line)?.fen ?? ''))
    const evaluated = await this.table.answers(keys)
    return {
      games: history.games.length,
      partial: !history.complete,
      rating,
      moves: repeated.map((move, i) => ({ ...move, checked: evaluated.filter(({ key, san }) => key === keys[i] && san === move.san).map(({ san, loss, reply }) => ({ san, loss, reply })) })),
    }
  }

  async climb(userId: string, from: RatingBand): Promise<RepertoireClimb> {
    const [student, { answers }] = await Promise.all([this.findBand(userId), findStudentRepertoire(this.prisma, userId)])
    const band = student?.ratingBand ?? DEFAULT_RATING_BAND
    const [upTo1000, from1000, from1400, from1800] = await Promise.all(RATING_BANDS.map((each) => this.table.frequencies(each)))
    const read = (color: PieceColor, { positions }: BandFrequencies) => readRepertoire({ color, depth: BAND_DEPTH[band], frequencies: positions, answers: answers[color] })
    const became = (['white', 'black'] as const).flatMap((color) =>
      climbedGaps(color, { UP_TO_1000: read(color, upTo1000), FROM_1000: read(color, from1000), FROM_1400: read(color, from1400), FROM_1800: read(color, from1800) }, from, band),
    )
    return { from, band, became: became.sort((a, b) => b.reach[band] - a.reach[band]) }
  }

  async keep(userId: string, choice: { color: PieceColor; line: string[]; move: string; source: RepertoireMoveSource }): Promise<KeptMove> {
    try {
      const { id, san, nextReview } = await this.answerGap.execute({ userId, ...choice })
      return { id, san, nextReview: nextReview.toISOString() }
    } catch (error) {
      if (error instanceof RepertoireMoveRefusedError) throw new BadRequestException(error.message)
      throw error
    }
  }

  // The move due the longest, marked as served.
  async next(userId: string, now: Date = new Date()): Promise<RepertoireNext> {
    const [first, ...rest] = await findOwnMoves(this.prisma, userId, now)
    if (!first) return { card: null, dueLeft: 0 }
    await this.prisma.repertoireMove.update({ where: { id: first.id }, data: { servedAt: now } })
    const { id, color, line, san } = first
    return { card: { id, color, line, san }, dueLeft: rest.length }
  }

  async attempt(userId: string, moveId: string, run: PuzzleRun, attemptId: string): Promise<RepertoireAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, moveId)
    if (recorded) return recorded
    try {
      const outcome = await this.prisma.$transaction((tx) => this.recordAttempt(tx, userId, moveId, run, attemptId), { timeout: 15_000 })
      return outcome ?? (await this.findRecorded(userId, attemptId, moveId))
    } catch (error) {
      if (error instanceof RepertoireMoveNotFoundError) throw new NotFoundException(error.message)
      if (error instanceof RepertoireAnswerRefusedError) throw new BadRequestException(error.message)
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return this.findRecorded(userId, attemptId, moveId)
      throw error
    }
  }

  // As in MistakesService: under a lock on the student's row; null when another send of the same
  // answer got here first, for the caller to read after this transaction.
  private async recordAttempt(tx: Prisma.TransactionClient, userId: string, moveId: string, run: PuzzleRun, attemptId: string): Promise<RepertoireAttemptOutcome | null> {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`
    if (await tx.repertoireAttempt.findUnique({ where: { userId_attemptId: { userId, attemptId } }, select: { id: true } })) return null

    const practice = await new PracticeRepertoireMove(new PrismaRepertoireRepository(tx), new PrismaPuzzleRepository(tx), new PrismaUserRepository(tx)).execute({ userId, moveId, run })
    const { result, quality, xpEarned } = practice
    await tx.repertoireAttempt.create({ data: { userId, attemptId, moveId, result, quality, xpEarned } })
    await tx.repertoireMove.update({ where: { id: moveId }, data: cardColumns(practice) })
    await tx.user.update({ where: { id: userId }, data: studentColumns(practice) })
    return { result, ...cardOutcome(practice) }
  }

  private async findRecorded(userId: string, attemptId: string, moveId: string): Promise<RepertoireAttemptOutcome> {
    const recorded = await this.findAttempt(userId, attemptId, moveId)
    if (!recorded) throw new ConflictException('This attempt could not be recorded.')
    return recorded
  }

  private async findAttempt(userId: string, attemptId: string, moveId: string): Promise<RepertoireAttemptOutcome | null> {
    const row = await this.prisma.repertoireAttempt.findUnique({
      where: { userId_attemptId: { userId, attemptId } },
      include: { move: { select: { nextReview: true, interval: true } }, user: { select: { xp: true } } },
    })
    if (!row) return null
    if (row.moveId !== moveId) throw new ConflictException('This attemptId was already used for another move.')
    const today = await this.progress.findToday(userId)
    return {
      result: row.result as PuzzleResult,
      xpEarned: row.xpEarned,
      dailyCapReached: false,
      nextReview: row.move.nextReview.toISOString(),
      intervalDays: row.move.interval,
      dailyGoal: today.dailyGoal,
      streak: today.streak,
      levelAfter: levelFromXp(row.user.xp),
    }
  }
}
