import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common'
import {
  DiagnoseOpenings,
  GAME_SPEEDS,
  GameSourceUnavailableError,
  PlayerNotFoundError,
  type CatalogCourse,
  type OpeningDiagnosis,
  type OpeningStyle,
  type PieceColor,
} from '@chess-openings/domain'
import { PrismaService } from '../../infrastructure/prisma.service'
import { LichessGamesSource } from '../../infrastructure/services/lichess-games.source'
import { ChessComGamesSource } from '../../infrastructure/services/chesscom-games.source'
import { DEFAULT_MAX_GAMES, type DiagnosisQueryDto } from './dto/diagnosis-query.dto'

const PLATFORM_NAME = { lichess: 'Lichess', chesscom: 'Chess.com' } as const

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
      return await this.diagnoseOpenings.execute({
        platform: query.platform,
        username: query.username,
        maxGames: query.maxGames ?? DEFAULT_MAX_GAMES,
        speeds: query.speeds ?? [...GAME_SPEEDS],
        catalog,
      })
    } catch (error) {
      if (error instanceof PlayerNotFoundError) {
        throw new NotFoundException(`Não encontramos "${query.username}" no ${PLATFORM_NAME[query.platform]}.`)
      }
      if (error instanceof GameSourceUnavailableError) {
        const wait = error.retryAfterSeconds ? ` Tente de novo em ${Math.ceil(error.retryAfterSeconds / 60)} minuto(s).` : ' Tente de novo daqui a pouco.'
        throw new ServiceUnavailableException(`O ${PLATFORM_NAME[query.platform]} não respondeu agora.${wait}`)
      }
      throw error
    }
  }

  // Read side (CQRS-lite): the courses and every line their lessons teach from the initial
  // position. Training cards and set-up positions (the tutorial) are left out.
  private async catalog(): Promise<CatalogCourse[]> {
    const openings = await this.prisma.opening.findMany({
      where: { isTutorial: false },
      select: {
        slug: true,
        name: true,
        family: true,
        style: true,
        lessons: {
          select: {
            exercises: {
              where: { cardKind: null, OR: [{ initialFen: null }, { initialFen: { startsWith: START_PLACEMENT } }] },
              select: { moves: { select: { id: true, san: true, parentId: true, isOpponentResponse: true } } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    })

    const courses: CatalogCourse[] = []
    for (const opening of openings) {
      const exercises = opening.lessons.flatMap((lesson) => lesson.exercises)
      const lines = exercises.flatMap((exercise) => linesOf(exercise.moves))
      const studentColor = studentColorOf(exercises.flatMap((exercise) => exercise.moves))
      if (lines.length === 0 || !studentColor) continue
      courses.push({
        slug: opening.slug,
        name: opening.name,
        family: opening.family,
        style: opening.style as OpeningStyle | null,
        studentColor,
        lines,
      })
    }
    return courses
  }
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
