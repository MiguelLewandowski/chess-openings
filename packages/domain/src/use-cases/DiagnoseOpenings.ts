import type {
  GamePlatform,
  GameSpeed,
  IGameHistorySource,
  PieceColor,
  PlayedGame,
} from '../services/IGameHistorySource'
import { openingFamilyKey } from '../entities/CourseRequest'
import type {
  CatalogCourse,
  CourseDeviation,
  CourseKinship,
  CourseRecommendation,
  DiagnosisConfidence,
  OpeningDiagnosis,
  OpeningStat,
  OpeningWeakness,
  RelatedCourse,
} from '../read-models/diagnosis.read-model'

// Below this many games an opening is listed but never called a weakness: 2 losses say
// nothing about an opening.
export const DIAGNOSIS_MIN_GAMES = 8
// A weakness must sit at least one standard deviation below the expected score; a strength
// as far above it.
const WEAKNESS_Z = -1
const STRENGTH_Z = 1
const MAX_WEAKNESSES = 3
const MAX_STRENGTHS = 3
const MAX_OPENINGS = 12
// The typical line stops where fewer than half of the games still agree, or here.
const TYPICAL_LINE_MAX_PLIES = 16
// A course covers a game when the game starts with the course's first moves (up to this many).
const COVER_PLIES = 6
// Share of a weakness's games a course must cover to be recommended for it.
const MIN_COVERAGE = 0.5
const MIN_ANALYSED_GAMES = 3
// A mate or a lost position says the same after the opening; it should not swamp the average.
const EVAL_CLAMP_CP = 1000

const POINTS = { win: 1, draw: 0.5, loss: 0 } as const

/** Elo expected score of a player against an opponent, from 0 to 1. */
export function expectedScore(playerRating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - playerRating) / 400))
}

export interface DiagnoseOpeningsInput {
  platform: GamePlatform
  username: string
  maxGames: number
  speeds: GameSpeed[]
  // The courses to recommend from; the caller reads them (CQRS-lite: a read, not a port).
  catalog: CatalogCourse[]
  minGames?: number
}

export class DiagnoseOpenings {
  constructor(private readonly sources: Record<GamePlatform, IGameHistorySource>) {}

  async execute(input: DiagnoseOpeningsInput): Promise<OpeningDiagnosis> {
    const minGames = input.minGames ?? DIAGNOSIS_MIN_GAMES
    const { games, complete } = await this.sources[input.platform].recentGames({
      username: input.username,
      maxGames: input.maxGames,
      speeds: input.speeds,
    })

    const groups = groupByOpening(games)
    const stats = groups.map(({ games: group }) => openingStat(group))

    const weaknesses: OpeningWeakness[] = groups
      .map((group, i) => ({ group, stat: stats[i] }))
      .filter(({ stat }) => stat.games >= minGames && stat.pointsDiff < 0 && stat.zScore <= WEAKNESS_Z)
      .sort((a, b) => a.stat.pointsDiff - b.stat.pointsDiff)
      .slice(0, MAX_WEAKNESSES)
      .map(({ group, stat }) => {
        const course = recommendCourse(group.games, input.catalog)
        const relatedCourse = course ? null : findRelatedCourse(group.games, input.catalog)
        return { ...stat, course, relatedCourse }
      })

    const strengths = stats
      .filter((stat) => stat.games >= minGames && stat.pointsDiff > 0 && stat.zScore >= STRENGTH_Z)
      .sort((a, b) => b.pointsDiff - a.pointsDiff)
      .slice(0, MAX_STRENGTHS)

    const dates = games.map((g) => g.playedAt).sort()

    return {
      platform: input.platform,
      username: input.username,
      speeds: input.speeds,
      gamesAnalyzed: games.length,
      partial: !complete,
      firstGameAt: dates[0] ?? null,
      lastGameAt: dates[dates.length - 1] ?? null,
      minGames,
      openings: stats.slice(0, MAX_OPENINGS),
      weaknesses,
      strengths,
    }
  }
}

interface OpeningGroup {
  games: PlayedGame[]
}

// Same opening family and same color, most played first (ties keep the order of first sight).
function groupByOpening(games: PlayedGame[]): OpeningGroup[] {
  const byKey = new Map<string, OpeningGroup>()
  for (const game of games) {
    const key = `${game.opening.family}\u0000${game.playerColor}`
    const group = byKey.get(key) ?? { games: [] }
    group.games.push(game)
    byKey.set(key, group)
  }
  return [...byKey.values()].sort((a, b) => b.games.length - a.games.length)
}

function openingStat(games: PlayedGame[]): OpeningStat {
  const n = games.length
  let points = 0
  let expected = 0
  let variance = 0
  let opponentRatings = 0
  for (const game of games) {
    const e = expectedScore(game.playerRating, game.opponentRating)
    points += POINTS[game.result]
    expected += e
    // Binomial variance per game; treating draws as coin flips overstates it a little, which
    // only makes the diagnosis more careful.
    variance += e * (1 - e)
    opponentRatings += game.opponentRating
  }

  const sd = Math.sqrt(variance)
  const pointsDiff = points - expected
  const zScore = sd > 0 ? pointsDiff / sd : 0
  const { family } = games[0].opening

  return {
    family,
    color: games[0].playerColor,
    games: n,
    wins: games.filter((g) => g.result === 'win').length,
    draws: games.filter((g) => g.result === 'draw').length,
    losses: games.filter((g) => g.result === 'loss').length,
    score: points / n,
    expectedScore: expected / n,
    pointsDiff,
    marginOfError: (1.96 * sd) / n,
    zScore,
    confidence: confidenceOf(zScore),
    averageOpponentRating: Math.round(opponentRatings / n),
    evaluation: averageEvaluation(games),
    typicalLine: typicalLine(games),
    ecos: mostCommon(games.map((g) => g.opening.eco).filter((eco): eco is string => eco !== null), 3),
  }
}

function confidenceOf(z: number): DiagnosisConfidence {
  const size = Math.abs(z)
  if (size >= 2) return 'high'
  if (size >= 1) return 'moderate'
  return 'low'
}

function averageEvaluation(games: PlayedGame[]): OpeningStat['evaluation'] {
  const values = games
    .filter((g) => g.evalCpAfterOpening !== null)
    .map((g) => {
      const cp = Math.max(-EVAL_CLAMP_CP, Math.min(EVAL_CLAMP_CP, g.evalCpAfterOpening as number))
      return g.playerColor === 'white' ? cp : -cp
    })
  if (values.length < MIN_ANALYSED_GAMES) return null
  return { games: values.length, averageCp: Math.round(values.reduce((a, b) => a + b, 0) / values.length) }
}

// Extends the line while at least half of all the games still play the same next move.
function typicalLine(games: PlayedGame[]): string[] {
  const line: string[] = []
  let following = games
  while (line.length < TYPICAL_LINE_MAX_PLIES) {
    const [next] = mostCommonWithCount(following.map((g) => g.moves[line.length]).filter((m): m is string => !!m))
    if (!next || next.count * 2 < games.length) break
    line.push(next.value)
    following = following.filter((g) => g.moves[line.length - 1] === next.value)
  }
  return line
}

function mostCommonWithCount(values: string[]): { value: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count)
}

function mostCommon(values: string[], limit: number): string[] {
  return mostCommonWithCount(values).slice(0, limit).map((v) => v.value)
}

function commonPrefix(lines: string[][]): string[] {
  if (lines.length === 0) return []
  const prefix: string[] = []
  for (let i = 0; ; i++) {
    const move = lines[0][i]
    if (move === undefined || lines.some((line) => line[i] !== move)) return prefix
    prefix.push(move)
  }
}

function startsWith(moves: string[], prefix: string[]): boolean {
  return prefix.every((move, i) => moves[i] === move)
}

function recommendCourse(games: PlayedGame[], catalog: CatalogCourse[]): CourseRecommendation | null {
  const color = games[0].playerColor
  let best: { course: CatalogCourse; covered: PlayedGame[] } | null = null

  for (const course of catalog) {
    if (course.studentColor !== color) continue
    const start = commonPrefix(course.lines).slice(0, COVER_PLIES)
    if (start.length === 0) continue
    const covered = games.filter((g) => startsWith(g.moves, start))
    if (covered.length > (best?.covered.length ?? 0)) best = { course, covered }
  }

  if (!best || best.covered.length < games.length * MIN_COVERAGE) return null

  const { course, covered } = best
  return {
    slug: course.slug,
    name: course.name,
    family: course.family,
    style: course.style,
    coveredGames: covered.length,
    deviation: mostCommonDeviation(covered, course, color),
  }
}

interface MoveNode {
  children: Map<string, MoveNode>
}

function buildTree(lines: string[][]): MoveNode {
  const root: MoveNode = { children: new Map() }
  for (const line of lines) {
    let node = root
    for (const move of line) {
      let child = node.children.get(move)
      if (!child) {
        child = { children: new Map() }
        node.children.set(move, child)
      }
      node = child
    }
  }
  return root
}

const moverOf = (ply: number): PieceColor => (ply % 2 === 0 ? 'white' : 'black')

// The first move of each game outside the course's lines, counted only when it is the player's
// own move (an opponent leaving the book is not the player's mistake), most frequent first.
// A place only a locked lesson covers is left out: naming the course's move there would give it
// away to anyone who asks for a diagnosis.
function mostCommonDeviation(games: PlayedGame[], course: CatalogCourse, color: PieceColor): CourseDeviation | null {
  const tree = buildTree(course.lines)
  const found = new Map<string, CourseDeviation>()

  for (const game of games) {
    let node = tree
    let ply = 0
    while (ply < game.moves.length && node.children.size > 0) {
      const child = node.children.get(game.moves[ply])
      if (!child) break
      node = child
      ply++
    }
    const leftTheCourse = ply < game.moves.length && node.children.size > 0
    if (!leftTheCourse || moverOf(ply) !== color) continue

    const line = game.moves.slice(0, ply)
    const courseMoves = [...node.children.keys()].filter((move) => course.openLines.some((open) => startsWith(open, [...line, move])))
    if (courseMoves.length === 0) continue
    const played = game.moves[ply]
    const key = [...line, played].join(' ')
    const entry = found.get(key) ?? { line, played, courseMoves, games: 0 }
    entry.games++
    found.set(key, entry)
  }

  return [...found.values()].sort((a, b) => b.games - a.games)[0] ?? null
}

// --- Related courses -------------------------------------------------------------------------

// A move that must (or must not) appear early in the player's games for the kinship to hold.
interface StructureMove {
  san: string
  by: PieceColor
}

interface CourseKinshipRule {
  kinship: CourseKinship
  // Normalized family keys (openingFamilyKey), as Lichess and Chess.com name the opening.
  families: string[]
  playerColor: PieceColor
  // Most of the games must show the structure: every `requires` move and no `excludes` move
  // within the first STRUCTURE_PLIES.
  requires: StructureMove[]
  excludes: StructureMove[]
  // The related course: its student's color and the moves all its lines start with.
  course: { studentColor: PieceColor; start: string[] }
}

const STRUCTURE_PLIES = 20
const CARO_KANN_EXCHANGE = ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5']
// White takes on d5 and Black takes back with the e-pawn, the c-pawn still at home: Carlsbad.
const CARLSBAD: Pick<CourseKinshipRule, 'requires' | 'excludes'> = {
  requires: [
    { san: 'cxd5', by: 'white' },
    { san: 'exd5', by: 'black' },
  ],
  excludes: [{ san: 'c5', by: 'black' }],
}

// Few and true on purpose: a relative is suggested only when a chess book would say the same.
// - The exchange Queen's Gambit Declined (Carlsbad: White d4+e3 against Black c6+d5) is the
//   Caro-Kann Exchange (White c3+d4 against Black d5+e6) with the colors reversed: Black in
//   the QGD has the pawns White has in the Caro-Kann Exchange, and the other way round.
// - The Caro-Kann is "the Slav against 1.e4": the same c6 and d5 pawns for Black.
const COURSE_KINSHIPS: CourseKinshipRule[] = [
  {
    kinship: 'reversed-carlsbad',
    families: ['queens gambit declined', 'queens gambit'],
    playerColor: 'black',
    ...CARLSBAD,
    course: { studentColor: 'white', start: CARO_KANN_EXCHANGE },
  },
  {
    kinship: 'reversed-carlsbad',
    families: ['queens gambit declined', 'queens gambit'],
    playerColor: 'white',
    ...CARLSBAD,
    course: { studentColor: 'black', start: CARO_KANN_EXCHANGE },
  },
  {
    kinship: 'caro-slav',
    families: ['slav defense'],
    playerColor: 'black',
    requires: [],
    excludes: [],
    course: { studentColor: 'black', start: ['e4', 'c6'] },
  },
]

function playedEarly(game: PlayedGame, move: StructureMove): boolean {
  return game.moves.slice(0, STRUCTURE_PLIES).some((san, ply) => san === move.san && moverOf(ply) === move.by)
}

function findRelatedCourse(games: PlayedGame[], catalog: CatalogCourse[]): RelatedCourse | null {
  const family = openingFamilyKey(games[0].opening.family)
  const color = games[0].playerColor

  for (const rule of COURSE_KINSHIPS) {
    if (rule.playerColor !== color || !rule.families.includes(family)) continue
    const showing = games.filter(
      (g) => rule.requires.every((m) => playedEarly(g, m)) && !rule.excludes.some((m) => playedEarly(g, m)),
    )
    if (showing.length < games.length * MIN_COVERAGE) continue

    const course = catalog.find(
      (c) => c.studentColor === rule.course.studentColor && startsWith(commonPrefix(c.lines), rule.course.start),
    )
    if (course) {
      return { slug: course.slug, name: course.name, family: course.family, style: course.style, kinship: rule.kinship }
    }
  }
  return null
}
