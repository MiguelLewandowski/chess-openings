import type {
  GamePlatform,
  GameSpeed,
  IGameHistorySource,
  PieceColor,
  PlayedGame,
} from '../services/IGameHistorySource'
import { chanceVerdicts, type ChanceVerdict } from '../entities/ChanceRuler'
import { openingFamilyKey } from '../entities/CourseRequest'
import { DEFAULT_LANGUAGE, type Language } from '../entities/Language'
import type {
  CatalogCourse,
  CourseDeviation,
  CourseKinship,
  CourseRecommendation,
  CourseRef,
  DiagnosedOpening,
  DiagnosisLead,
  LessonRef,
  NextStep,
  NextStepReason,
  OpeningDiagnosis,
  OpeningStat,
  RelatedCourse,
} from '../read-models/diagnosis.read-model'

// Below this many games an opening is listed but never judged: 2 losses say nothing about it.
export const DIAGNOSIS_MIN_GAMES = 8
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
// A move out of the course is named only when it is a habit: this many games, and this share of
// the opening's. One odd game says nothing.
const DEVIATION_MIN_GAMES = 3
const DEVIATION_MIN_SHARE = 0.25
// Another opening of the player points to a course only with this many games.
const ALSO_PLAYED_MIN_GAMES = 3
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
  // Between two courses that fit the same, the one in this language comes first.
  language?: Language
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

    const catalog = inLanguageFirst(input.catalog, input.language ?? DEFAULT_LANGUAGE)
    const groups = groupByOpening(games)
    const verdicts = verdictsOf(groups, minGames)
    const openings = groups.map((group, i): GroupedStat => ({ group, stat: openingStat(group, verdicts[i]) }))
    const diagnosed = ({ group, stat }: GroupedStat): DiagnosedOpening => {
      const course = recommendCourse(group, catalog)
      return { ...stat, course, relatedCourse: course ? null : findRelatedCourse(group, catalog) }
    }

    const below = openings.filter(({ stat }) => stat.verdict === 'below').sort((a, b) => a.stat.pointsDiff - b.stat.pointsDiff)
    const above = openings.filter(({ stat }) => stat.verdict === 'above').sort((a, b) => b.stat.pointsDiff - a.stat.pointsDiff)
    const mostPlayed = openings.find(({ stat }) => stat.family !== UNKNOWN_FAMILY) ?? openings[0]
    const found = below[0] ?? above[0] ?? mostPlayed
    const lead: DiagnosisLead | null = found
      ? { kind: below[0] ? 'weakness' : above[0] ? 'strength' : 'fact', opening: diagnosed(found) }
      : null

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
      openings: openings.slice(0, MAX_OPENINGS).map(({ stat }) => stat),
      weaknesses: below.slice(0, MAX_WEAKNESSES).map(diagnosed),
      strengths: above.slice(0, MAX_STRENGTHS).map(({ stat }) => stat),
      lead,
      nextStep: lead && nextStepOf(lead.opening, openings, games, catalog),
    }
  }
}

// How the sources name a game whose opening the platform did not tell.
const UNKNOWN_FAMILY = 'Unknown'

interface GroupedStat {
  group: PlayedGame[]
  stat: OpeningStat
}

const inLanguageFirst = (catalog: CatalogCourse[], language: Language) =>
  [...catalog].sort((a, b) => Number(b.language === language) - Number(a.language === language))

// The openings with a name and enough games are judged together; the others are never judged.
function verdictsOf(groups: PlayedGame[][], minGames: number): ChanceVerdict[] {
  const judged = groups.filter((group) => group.length >= minGames && group[0].opening.family !== UNKNOWN_FAMILY)
  const verdicts = chanceVerdicts(
    judged.map((group) => ({
      expected: group.map((game) => expectedScore(game.playerRating, game.opponentRating)),
      points: group.reduce((points, game) => points + POINTS[game.result], 0),
    })),
  )
  return groups.map((group) => verdicts[judged.indexOf(group)] ?? 'chance')
}

// Same opening family and same color, most played first (ties keep the order of first sight).
function groupByOpening(games: PlayedGame[]): PlayedGame[][] {
  const byKey = new Map<string, PlayedGame[]>()
  for (const game of games) {
    const key = `${game.opening.family}\u0000${game.playerColor}`
    const group = byKey.get(key) ?? []
    group.push(game)
    byKey.set(key, group)
  }
  return [...byKey.values()].sort((a, b) => b.length - a.length)
}

function openingStat(games: PlayedGame[], verdict: ChanceVerdict): OpeningStat {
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
    pointsDiff: points - expected,
    marginOfError: (1.96 * sd) / n,
    verdict,
    averageOpponentRating: Math.round(opponentRatings / n),
    evaluation: averageEvaluation(games),
    typicalLine: typicalLine(games),
    ecos: mostCommon(games.map((g) => g.opening.eco).filter((eco): eco is string => eco !== null), 3),
  }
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

const refOf = ({ slug, name, family, style, language }: CourseRef): CourseRef => ({ slug, name, family, style, language })
const lessonRefOf = ({ id, number, title }: LessonRef): LessonRef => ({ id, number, title })

const linesOf = (course: CatalogCourse) => course.lessons.flatMap((lesson) => lesson.lines)

function recommendCourse(games: PlayedGame[], catalog: CatalogCourse[]): CourseRecommendation | null {
  const color = games[0].playerColor
  let best: { course: CatalogCourse; covered: PlayedGame[] } | null = null

  for (const course of catalog) {
    if (course.studentColor !== color) continue
    const start = commonPrefix(linesOf(course)).slice(0, COVER_PLIES)
    if (start.length === 0) continue
    const covered = games.filter((g) => startsWith(g.moves, start))
    if (covered.length > (best?.covered.length ?? 0)) best = { course, covered }
  }

  if (!best || best.covered.length < games.length * MIN_COVERAGE) return null

  const { course, covered } = best
  return { ...refOf(course), coveredGames: covered.length, deviation: habitualDeviation(covered, games.length, course, color) }
}

interface MoveNode {
  children: Map<string, MoveNode>
  // The first lesson open to everyone that plays the move leading here; undefined when only
  // locked ones do: naming the move would give it away to anyone who asks for a diagnosis.
  openLesson?: LessonRef
}

const moverOf = (ply: number): PieceColor => (ply % 2 === 0 ? 'white' : 'black')

// The same moves by each side in another order: the same position, for the length of an opening.
function transpositionKey(line: string[]): string {
  const of = (color: PieceColor) => line.filter((_, ply) => moverOf(ply) === color).sort().join(' ')
  return `${of('white')}|${of('black')}`
}

interface CourseTree {
  root: MoveNode
  // Every position of the course, by the moves that make it, whatever their order.
  byMoves: Map<string, MoveNode>
}

function buildTree(course: CatalogCourse): CourseTree {
  const root: MoveNode = { children: new Map() }
  const byMoves = new Map<string, MoveNode>()
  for (const lesson of course.lessons) {
    for (const line of lesson.lines) {
      let node = root
      line.forEach((move, ply) => {
        let child = node.children.get(move)
        if (!child) {
          child = { children: new Map() }
          node.children.set(move, child)
          const key = transpositionKey(line.slice(0, ply + 1))
          if (!byMoves.has(key)) byMoves.set(key, child)
        }
        if (lesson.open) child.openLesson ??= lessonRefOf(lesson)
        node = child
      })
    }
  }
  return { root, byMoves }
}

// Where the game leaves the course for good: the ply of the first move outside its lines, unless
// the game comes back to one of its positions later (only the order of the moves was another).
function leavesCourseAt(moves: string[], { root, byMoves }: CourseTree): { ply: number; node: MoveNode } | null {
  let node = root
  let ply = 0
  while (ply < moves.length && node.children.size > 0) {
    const child = node.children.get(moves[ply])
    if (child) {
      node = child
      ply++
      continue
    }
    let back: MoveNode | undefined
    let at = ply + 1
    while (!back && at < moves.length) back = byMoves.get(transpositionKey(moves.slice(0, ++at)))
    if (!back) return { ply, node }
    node = back
    ply = at
  }
  return null
}

// The player's own move that leaves the course most often (an opponent leaving the book is not
// the player's doing), when it is a habit and not one odd game.
function habitualDeviation(covered: PlayedGame[], total: number, course: CatalogCourse, color: PieceColor): CourseDeviation | null {
  const tree = buildTree(course)
  const found = new Map<string, CourseDeviation>()

  for (const game of covered) {
    const left = leavesCourseAt(game.moves, tree)
    if (!left || moverOf(left.ply) !== color) continue

    const taught = [...left.node.children].filter(([, child]) => child.openLesson)
    const lesson = taught[0]?.[1].openLesson
    if (!lesson) continue
    const line = game.moves.slice(0, left.ply)
    const courseMoves = taught.map(([move]) => move)
    const played = game.moves[left.ply]
    const key = [...line, played].join(' ')
    const entry = found.get(key) ?? { line, played, courseMoves, games: 0, lesson }
    entry.games++
    found.set(key, entry)
  }

  const [most] = [...found.values()].sort((a, b) => b.games - a.games)
  return most && most.games >= DEVIATION_MIN_GAMES && most.games >= total * DEVIATION_MIN_SHARE ? most : null
}

// --- Next step -------------------------------------------------------------------------------

const firstOpenLesson = (course: CatalogCourse): LessonRef | null => {
  const lesson = course.lessons.find(({ open }) => open)
  return lesson ? lessonRefOf(lesson) : null
}

// Every reading ends in something to play here: the course of the lead opening, else the closest
// one, with the true reason why it is close.
function nextStepOf(lead: DiagnosedOpening, openings: GroupedStat[], games: PlayedGame[], catalog: CatalogCourse[]): NextStep | null {
  const stepTo = ({ slug }: CourseRef, reason: NextStepReason, lesson?: LessonRef): NextStep | null => {
    const course = catalog.find((c) => c.slug === slug)
    return course ? { course: refOf(course), lesson: lesson ?? firstOpenLesson(course), reason } : null
  }

  const own = lead.course
  if (own?.deviation) return stepTo(own, { kind: 'deviation' }, own.deviation.lesson)
  if (own) return stepTo(own, { kind: 'same-opening', games: own.coveredGames, of: lead.games })
  if (lead.relatedCourse) return stepTo(lead.relatedCourse, { kind: 'kinship', kinship: lead.relatedCourse.kinship })

  for (const { group, stat } of openings) {
    if (stat.games < ALSO_PLAYED_MIN_GAMES) break
    const course = recommendCourse(group, catalog)
    if (!course) continue
    const { family, color } = stat
    return stepTo(course, { kind: 'also-played', family, color, games: stat.games }, course.deviation?.lesson)
  }

  return byFirstMove(lead.color, games, catalog, stepTo) ?? (catalog[0] ? stepTo(catalog[0], { kind: 'catalog' }) : null)
}

// The first move is White's: the player's own with White, the one they answer with Black. The
// color of the lead opening goes first, so the course speaks of the same games.
function byFirstMove(
  leadColor: PieceColor,
  games: PlayedGame[],
  catalog: CatalogCourse[],
  stepTo: (course: CourseRef, reason: NextStepReason) => NextStep | null,
): NextStep | null {
  const colors: PieceColor[] = leadColor === 'white' ? ['white', 'black'] : ['black', 'white']
  for (const color of colors) {
    const played = games.filter((game) => game.playerColor === color)
    const [best] = catalog
      .filter((course) => course.studentColor === color)
      .map((course) => ({ course, move: commonPrefix(linesOf(course))[0] }))
      .filter((c): c is { course: CatalogCourse; move: string } => c.move !== undefined)
      .map(({ course, move }) => ({ course, move, count: played.filter((game) => game.moves[0] === move).length }))
      .sort((a, b) => b.count - a.count)
    if (best && best.count > 0) {
      return stepTo(best.course, { kind: 'first-move', move: best.move, color, games: best.count, of: played.length })
    }
  }
  return null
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
      (c) => c.studentColor === rule.course.studentColor && startsWith(commonPrefix(linesOf(c)), rule.course.start),
    )
    if (course) return { ...refOf(course), kinship: rule.kinship }
  }
  return null
}
