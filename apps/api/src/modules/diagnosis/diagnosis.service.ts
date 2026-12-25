import { HttpException, HttpStatus, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import {
  DiagnoseOpenings,
  GAME_SPEEDS,
  GameSourceUnavailableError,
  PlayerNotFoundError,
  canOpenLesson,
  isPlayedOnce,
  DEFAULT_LANGUAGE,
  type CatalogCourse,
  type OpeningDiagnosis,
  type OpeningStyle,
  type PieceColor,
} from '@chess-openings/domain'
import { PUBLISHED } from '../../infrastructure/course-visibility.query'
import { PrismaService } from '../../infrastructure/prisma.service'
import { LichessGamesSource } from '../../infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../../infrastructure/services/chesscom-games.source'
import {
  GAMES_CACHE_TTL_MS,
  PARTIAL_GAMES_CACHE_TTL_MS,
  TtlCache,
} from '../../infrastructure/services/game-source-http'
import { DEFAULT_MAX_GAMES, type DiagnosisQueryDto } from './dto/diagnosis-query.dto'

// Diagnoses the share card may compute in a minute, for every card together.
export const CARD_BUDGET_PER_MINUTE = 20

// The importer stores the initial FEN even for lessons that start from the usual position.
const START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w '

interface MoveRow {
  id: string
  san: string
  parentId: string | null
  isOpponentResponse: boolean
}

@Injectable()
export class DiagnosisService {
  private readonly diagnoseOpenings: DiagnoseOpenings
  // The last diagnoses, for the share card and the link preview: they read what the visitor
  // already computed instead of spending a diagnosis (and a call to the platform).
  private readonly results = new TtlCache<OpeningDiagnosis>(GAMES_CACHE_TTL_MS)
  private readonly cardBudget = new SlidingWindowBudget(CARD_BUDGET_PER_MINUTE, 60_000)

  constructor(
    private readonly prisma: PrismaService,
    lichess: LichessGamesSource,
    chesscom: ChessComGamesSource,
  ) {
    this.diagnoseOpenings = new DiagnoseOpenings({ lichess, chesscom })
  }

  async diagnose(query: DiagnosisQueryDto): Promise<OpeningDiagnosis> {
    const catalog = await this.catalog()
    try {
      const diagnosis = await this.diagnoseOpenings.execute({
        platform: query.platform,
        username: query.username,
        maxGames: query.maxGames ?? DEFAULT_MAX_GAMES,
        speeds: query.speeds ?? [...GAME_SPEEDS],
        catalog,
        language: query.language,
      })
      this.results.set(resultKey(query), diagnosis, diagnosis.partial ? PARTIAL_GAMES_CACHE_TTL_MS : GAMES_CACHE_TTL_MS)
      return diagnosis
    } catch (error) {
      // Stable codes, not sentences: the web writes the message in the visitor's language.
      if (error instanceof PlayerNotFoundError) {
        throw new NotFoundException({ code: 'PLAYER_NOT_FOUND', message: 'Player not found.' })
      }
      if (error instanceof GameSourceUnavailableError) {
        throw new ServiceUnavailableException({
          code: 'SOURCE_UNAVAILABLE',
          message: 'The game source did not answer.',
          retryAfterSeconds: error.retryAfterSeconds,
        })
      }
      throw error
    }
  }

  /** The diagnosis computed in the last minutes for the same query; 404 when there is none. */
  cached(query: DiagnosisQueryDto): OpeningDiagnosis {
    const diagnosis = this.results.get(resultKey(query))
    if (!diagnosis) throw new NotFoundException('Nenhum diagnóstico recente para este usuário.')
    return diagnosis
  }

  /** For the share card: what is in memory, else a new diagnosis if the cards' budget allows. */
  async forCard(query: DiagnosisQueryDto): Promise<OpeningDiagnosis> {
    const cached = this.results.get(resultKey(query))
    if (cached) return cached
    if (!this.cardBudget.take()) {
      throw new HttpException({ code: 'CARD_BUDGET_EXHAUSTED', message: 'Too many card diagnoses; try again soon.' }, HttpStatus.TOO_MANY_REQUESTS)
    }
    return this.diagnose(query)
  }

  // Read side (CQRS-lite): the courses and every line their lessons teach from the initial
  // position. Training cards, set-up positions and what is played once are left out.
  private async catalog(): Promise<CatalogCourse[]> {
    const openings = await this.prisma.opening.findMany({
      where: { ...PUBLISHED, isTutorial: false },
      select: {
        slug: true,
        name: true,
        family: true,
        style: true,
        language: true,
        status: true,
        accessMode: true,
        freeLessonCount: true,
        lessons: {
          where: { retiredAt: null },
          select: {
            id: true,
            order: true,
            title: true,
            part: true,
            exercises: {
              where: { cardKind: null, retiredAt: null, OR: [{ initialFen: null }, { initialFen: { startsWith: START_PLACEMENT } }] },
              select: { moves: { select: { id: true, san: true, parentId: true, isOpponentResponse: true } } },
            },
          },
          orderBy: { order: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    })

    const courses: CatalogCourse[] = []
    for (const opening of openings) {
      const lessons = opening.lessons
        .map((lesson, index) => ({
          id: lesson.id,
          number: index + 1,
          title: lesson.title,
          lines: isPlayedOnce({ isTutorial: false, part: lesson.part }) ? [] : lesson.exercises.flatMap((exercise) => linesOf(exercise.moves)),
          open: canOpenLesson({ ...opening, lessonId: lesson.id, hasAccess: false }),
        }))
        .filter((lesson) => lesson.lines.length > 0)
      const studentColor = studentColorOf(opening.lessons.flatMap((lesson) => lesson.exercises.flatMap((exercise) => exercise.moves)))
      if (lessons.length === 0 || !studentColor) continue
      const { slug, name, family, language } = opening
      courses.push({ slug, name, family, language, style: opening.style as OpeningStyle | null, studentColor, lessons })
    }
    return courses
  }
}

function resultKey(query: DiagnosisQueryDto): string {
  const speeds = [...(query.speeds ?? GAME_SPEEDS)].sort().join(',')
  return `${query.platform}|${query.username.toLowerCase()}|${query.maxGames ?? DEFAULT_MAX_GAMES}|${speeds}|${query.language ?? DEFAULT_LANGUAGE}`
}

// Root-to-leaf paths of a lesson's move tree.
function linesOf(moves: MoveRow[]): string[][] {
  const children = new Map<string | null, MoveRow[]>()
  for (const move of moves) {
    const siblings = children.get(move.parentId) ?? []
    siblings.push(move)
    children.set(move.parentId, siblings)
  }
  const lines: string[][] = []
  const walk = (parentId: string | null, line: string[]) => {
    const next = children.get(parentId) ?? []
    if (next.length === 0) {
      if (line.length > 0) lines.push(line)
      return
    }
    for (const move of next) walk(move.id, [...line, move.san])
  }
  walk(null, [])
  return lines
}

// From the initial position the first move is White's: if the app plays it, the student is Black.
function studentColorOf(moves: MoveRow[]): PieceColor | null {
  const first = moves.find((move) => move.parentId === null)
  if (!first) return null
  return first.isOpponentResponse ? 'black' : 'white'
}

// At most `limit` takes in any window of `windowMs`, counted for the whole process.
class SlidingWindowBudget {
  private taken: number[] = []

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  take(now = Date.now()): boolean {
    this.taken = this.taken.filter((at) => now - at < this.windowMs)
    if (this.taken.length >= this.limit) return false
    this.taken.push(now)
    return true
  }
}
