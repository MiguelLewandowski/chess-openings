import { describe, it, expect } from 'vitest'
import { DiagnoseOpenings, expectedScore } from '../DiagnoseOpenings'
import type { GamePlatform, GameResult, IGameHistorySource, PieceColor, PlayedGame } from '../../services/IGameHistorySource'
import type { Language } from '../../entities/Language'
import type { CatalogCourse } from '../../read-models/diagnosis.read-model'

const SICILIAN = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']
const FRENCH = ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6']
const ITALIAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']

let nextId = 0
function game(
  family: string,
  color: PieceColor,
  result: GameResult,
  moves: string[],
  opts: { rating?: number; opponent?: number; evalCp?: number | null } = {},
): PlayedGame {
  nextId += 1
  return {
    id: `g${nextId}`,
    url: null,
    playedAt: new Date(Date.UTC(2026, 10, 1 + (nextId % 28))).toISOString(),
    speed: 'blitz',
    playerColor: color,
    playerRating: opts.rating ?? 1500,
    opponentRating: opts.opponent ?? 1500,
    result,
    opening: { family, name: family, eco: null },
    moves,
    evalCpAfterOpening: opts.evalCp ?? null,
  }
}

function times(n: number, make: () => PlayedGame): PlayedGame[] {
  return Array.from({ length: n }, make)
}

function source(games: PlayedGame[]): IGameHistorySource {
  return { recentGames: async ({ maxGames }) => ({ games: games.slice(0, maxGames), complete: true }) }
}

function diagnose(
  games: PlayedGame[],
  catalog: CatalogCourse[] = [],
  { platform = 'lichess', language }: { platform?: GamePlatform; language?: Language } = {},
) {
  const sources = { lichess: source(games), chesscom: source(games) }
  return new DiagnoseOpenings(sources).execute({
    platform,
    username: 'aluno',
    maxGames: 200,
    speeds: ['blitz', 'rapid', 'classical'],
    catalog,
    language,
  })
}

// A free course with one lesson per line: l1, l2...
const freeCourse = ({ lines, ...course }: Omit<CatalogCourse, 'lessons' | 'language'> & { lines: string[][]; language?: Language }): CatalogCourse => ({
  language: 'pt',
  ...course,
  lessons: lines.map((line, i) => ({ id: `${course.slug}-l${i + 1}`, number: i + 1, title: `Lição ${i + 1}`, lines: [line], open: true })),
})

const sicilianCourse = freeCourse({
  slug: 'defesa-siciliana-equilibrado',
  name: 'Defesa Siciliana — Equilibrado',
  family: 'defesa-siciliana',
  style: 'BALANCED',
  studentColor: 'black',
  lines: [
    ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'Be3', 'e5'],
    ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5'],
  ],
})

describe('expectedScore (Elo)', () => {
  it('gives 50% between equal ratings', () => {
    expect(expectedScore(1500, 1500)).toBeCloseTo(0.5, 6)
  })

  it('gives about 76% to the player 200 points above', () => {
    expect(expectedScore(1700, 1500)).toBeCloseTo(0.7597, 3)
    expect(expectedScore(1500, 1700)).toBeCloseTo(0.2403, 3)
  })
})

describe('DiagnoseOpenings', () => {
  it('flags a frequent opening scored far below the ratings (golden case)', async () => {
    // 20 Sicilians with Black against equal opponents: 3 wins and 17 losses (15% vs 50%).
    const games = [
      ...times(3, () => game('Sicilian Defense', 'black', 'win', SICILIAN)),
      ...times(17, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
      ...times(10, () => game('Italian Game', 'white', 'win', ITALIAN)),
      ...times(10, () => game('Italian Game', 'white', 'loss', ITALIAN)),
    ]

    const result = await diagnose(games)

    expect(result.gamesAnalyzed).toBe(40)
    expect(result.weaknesses).toHaveLength(1)
    const [weak] = result.weaknesses
    expect(weak.family).toBe('Sicilian Defense')
    expect(weak.color).toBe('black')
    expect(weak.games).toBe(20)
    expect(weak.score).toBeCloseTo(0.15, 6)
    expect(weak.expectedScore).toBeCloseTo(0.5, 6)
    expect(weak.pointsDiff).toBeCloseTo(-7, 6)
    expect(weak.verdict).toBe('below')
    expect(weak.course).toBeNull()
  })

  it('compares against the score the ratings predict, not against 50%', async () => {
    // 40% against opponents 200 points stronger is above the 24% the ratings predict.
    const games = [
      ...times(8, () => game('French Defense', 'black', 'win', FRENCH, { opponent: 1700 })),
      ...times(12, () => game('French Defense', 'black', 'loss', FRENCH, { opponent: 1700 })),
    ]

    const result = await diagnose(games)

    expect(result.weaknesses).toEqual([])
    const [french] = result.openings
    expect(french.score).toBeCloseTo(0.4, 6)
    expect(french.expectedScore).toBeCloseTo(0.2403, 3)
    expect(french.pointsDiff).toBeGreaterThan(0)
  })

  it('does not accuse an opening played too few times', async () => {
    const games = [
      ...times(4, () => game('French Defense', 'black', 'loss', FRENCH)),
      ...times(10, () => game('Italian Game', 'white', 'win', ITALIAN)),
      ...times(10, () => game('Italian Game', 'white', 'loss', ITALIAN)),
    ]

    const result = await diagnose(games)

    expect(result.weaknesses).toEqual([])
    expect(result.openings.find((o) => o.family === 'French Defense')?.games).toBe(4)
  })

  it('does not flag a small gap that chance explains', async () => {
    // 9 of 20 against equal ratings: 45% vs 50%, well inside the margin of error.
    const games = [
      ...times(9, () => game('French Defense', 'black', 'win', FRENCH)),
      ...times(11, () => game('French Defense', 'black', 'loss', FRENCH)),
    ]

    const result = await diagnose(games)

    expect(result.weaknesses).toEqual([])
    expect(result.openings[0].verdict).toBe('chance')
    expect(result.openings[0].marginOfError).toBeGreaterThan(0.2)
  })

  it('counts draws as half a point', async () => {
    const games = times(10, () => game('French Defense', 'black', 'draw', FRENCH))

    const [french] = (await diagnose(games)).openings

    expect(french.draws).toBe(10)
    expect(french.score).toBeCloseTo(0.5, 6)
  })

  it('keeps the same opening apart by color', async () => {
    const games = [
      ...times(3, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
      ...times(2, () => game('Sicilian Defense', 'white', 'win', SICILIAN)),
    ]

    const result = await diagnose(games)

    expect(result.openings.map((o) => `${o.family}/${o.color}/${o.games}`)).toEqual([
      'Sicilian Defense/black/3',
      'Sicilian Defense/white/2',
    ])
  })

  it('ranks weaknesses by the points they cost and keeps at most three', async () => {
    const lose = (family: string, wins: number, losses: number) => [
      ...times(wins, () => game(family, 'white', 'win', [family])),
      ...times(losses, () => game(family, 'white', 'loss', [family])),
    ]
    const games = [...lose('A', 0, 10), ...lose('B', 1, 19), ...lose('C', 1, 15), ...lose('D', 0, 12)]

    const result = await diagnose(games)

    expect(result.weaknesses.map((w) => w.family)).toEqual(['B', 'C', 'D'])
  })

  it('recommends the course whose lines the weak games follow, and says where the player leaves them', async () => {
    // Najdorf move order in the course is ...a6; the player plays 5...Nc6 in most games.
    const leaves = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Nf6']
    const games = [
      ...times(12, () => game('Sicilian Defense', 'black', 'loss', leaves)),
      ...times(4, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
    ]

    const result = await diagnose(games, [sicilianCourse])

    const [weak] = result.weaknesses
    expect(weak.course).toMatchObject({ slug: 'defesa-siciliana-equilibrado', family: 'defesa-siciliana', coveredGames: 16 })
    expect(weak.course?.deviation).toEqual({
      line: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4'],
      played: 'Nc6',
      courseMoves: ['Nf6'],
      games: 12,
      lesson: { id: 'defesa-siciliana-equilibrado-l1', number: 1, title: 'Lição 1' },
    })
  })

  it('does not name a move played once or twice, nor in under a quarter of the games', async () => {
    const leaves = [...SICILIAN.slice(0, 7), 'Nc6', 'Nc3', 'Nf6']
    const withLeaving = (odd: number, inBook: number) => [
      ...times(odd, () => game('Sicilian Defense', 'black', 'loss', leaves)),
      ...times(inBook, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
    ]
    const deviationOf = async (odd: number, inBook: number) =>
      (await diagnose(withLeaving(odd, inBook), [sicilianCourse])).lead?.opening.course?.deviation?.games ?? null

    expect(await deviationOf(2, 5)).toBeNull()
    expect(await deviationOf(3, 9)).toBe(3)
    expect(await deviationOf(3, 10)).toBeNull()
  })

  it('does not take another move order for leaving the course', async () => {
    // 2...Nc6 3.d4 cxd4 4.Nxd4 d6 5.Nc3 Nf6 reaches a position of this course by another road.
    const course = freeCourse({
      ...sicilianCourse,
      lines: [
        ['e4', 'c5', 'c3', 'Nf6'],
        ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'Nc6', 'Bg5', 'e6'],
      ],
    })
    const otherOrder = ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'd6', 'Nc3', 'Nf6', 'Bg5']
    const deviationOf = async (moves: string[]) =>
      (await diagnose(times(8, () => game('Sicilian Defense', 'black', 'loss', moves)), [course])).lead?.opening.course?.deviation

    expect(await deviationOf([...otherOrder, 'e6'])).toBeNull()
    // Back in the course, then out of it for real: that is the place it names.
    expect(await deviationOf([...otherOrder, 'Bd7'])).toMatchObject({ line: otherOrder, played: 'Bd7', courseMoves: ['e6'] })
  })

  it('does not tell the move of a lesson the visitor cannot open, but still recommends the paid course', async () => {
    const leaves = [...SICILIAN.slice(0, 7), 'Nc6', 'Nc3', 'Nf6']
    const games = times(16, () => game('Sicilian Defense', 'black', 'loss', leaves))
    const [free] = (await diagnose(games, [sicilianCourse])).weaknesses
    expect(free.course?.deviation?.courseMoves).toEqual(['Nf6'])

    // Only the 2.c3 lesson is a free sample; the games leave the course inside a locked one.
    const [open, sample] = sicilianCourse.lessons
    const paid: CatalogCourse = { ...sicilianCourse, lessons: [{ ...open, open: false }, sample] }
    const [weak] = (await diagnose(games, [paid])).weaknesses

    expect(weak.course).toMatchObject({ slug: sicilianCourse.slug, coveredGames: 16, deviation: null })
  })

  it('does not recommend a course for the other color', async () => {
    const whiteCourse: CatalogCourse = { ...sicilianCourse, studentColor: 'white' }
    const games = times(16, () => game('Sicilian Defense', 'black', 'loss', SICILIAN))

    const [weak] = (await diagnose(games, [whiteCourse])).weaknesses

    expect(weak.course).toBeNull()
  })

  it('says honestly there is no course when the catalog covers another opening', async () => {
    const frenchCourse = freeCourse({
      slug: 'defesa-francesa-equilibrado',
      name: 'Defesa Francesa — Equilibrado',
      family: 'defesa-francesa',
      style: 'BALANCED',
      studentColor: 'black',
      lines: [['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5']],
    })
    const games = times(16, () => game('Sicilian Defense', 'black', 'loss', SICILIAN))

    const [weak] = (await diagnose(games, [frenchCourse])).weaknesses

    expect(weak.course).toBeNull()
  })

  it('does not recommend a course that only a minority of the weak games follow', async () => {
    const other = ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6']
    const games = [
      ...times(3, () => game('Sicilian Defense', 'black', 'loss', SICILIAN)),
      ...times(13, () => game('Sicilian Defense', 'black', 'loss', other)),
    ]
    // Only the open Sicilian (3 of 16 games) starts like this course.
    const openOnly: CatalogCourse = { ...sicilianCourse, lessons: [sicilianCourse.lessons[0]] }

    const [weak] = (await diagnose(games, [openOnly])).weaknesses

    expect(weak.course).toBeNull()
  })

  it('finds the line most games share and averages the evaluation from the player side', async () => {
    const games = [
      ...times(6, () => game('French Defense', 'black', 'loss', FRENCH, { evalCp: 120 })),
      ...times(2, () => game('French Defense', 'black', 'loss', ['e4', 'e6', 'd3', 'd5'], { evalCp: 80 })),
      ...times(2, () => game('French Defense', 'black', 'loss', ['e4', 'e6', 'd4', 'd5'], { evalCp: null })),
    ]

    const [french] = (await diagnose(games)).openings

    expect(french.typicalLine).toEqual(FRENCH)
    // White's +1.2 and +0.8 are -1.2 and -0.8 for the Black player: (6*-120 + 2*-80) / 8.
    expect(french.evaluation).toEqual({ games: 8, averageCp: -110 })
  })

  it('leaves the evaluation out with fewer than three analysed games', async () => {
    const games = [
      ...times(2, () => game('French Defense', 'black', 'loss', FRENCH, { evalCp: 50 })),
      ...times(8, () => game('French Defense', 'black', 'loss', FRENCH)),
    ]

    const [french] = (await diagnose(games)).openings

    expect(french.evaluation).toBeNull()
  })

  it('uses the source of the chosen platform and reports the period analysed', async () => {
    const games = [game('French Defense', 'black', 'win', FRENCH), game('French Defense', 'black', 'loss', FRENCH)]
    const empty: IGameHistorySource = { recentGames: async () => ({ games: [], complete: true }) }

    const result = await new DiagnoseOpenings({ lichess: empty, chesscom: source(games) }).execute({
      platform: 'chesscom',
      username: 'aluno',
      maxGames: 50,
      speeds: ['rapid'],
      catalog: [],
    })

    expect(result.platform).toBe('chesscom')
    expect(result.gamesAnalyzed).toBe(2)
    expect(result.firstGameAt! <= result.lastGameAt!).toBe(true)
  })

  it('says the diagnosis is partial when the platform sent only part of the games in time', async () => {
    // Golden: 200 asked, 120 arrived before the deadline.
    const arrived = times(120, () => game('French Defense', 'black', 'win', FRENCH))
    const slow: IGameHistorySource = { recentGames: async () => ({ games: arrived, complete: false }) }

    const result = await new DiagnoseOpenings({ lichess: slow, chesscom: slow }).execute({
      platform: 'lichess',
      username: 'aluno',
      maxGames: 200,
      speeds: ['blitz'],
      catalog: [],
    })

    expect(result).toMatchObject({ gamesAnalyzed: 120, partial: true })
  })

  it('is not partial when the platform sent everything', async () => {
    const result = await diagnose([game('French Defense', 'black', 'win', FRENCH)])

    expect(result.partial).toBe(false)
  })

  it('points out the openings clearly above the expected score as strengths, the best first', async () => {
    const games = [
      // 14 of 16 Italians with White against equals: far above the 50% expected.
      ...times(14, () => game('Italian Game', 'white', 'win', ITALIAN)),
      ...times(2, () => game('Italian Game', 'white', 'loss', ITALIAN)),
      // 6 of 10 Frenches: above, but within chance.
      ...times(6, () => game('French Defense', 'black', 'win', FRENCH)),
      ...times(4, () => game('French Defense', 'black', 'loss', FRENCH)),
      // Few games: never a strength.
      ...times(5, () => game('Sicilian Defense', 'black', 'win', SICILIAN)),
    ]

    const { strengths, weaknesses } = await diagnose(games)

    expect(weaknesses).toEqual([])
    expect(strengths).toHaveLength(1)
    expect(strengths[0]).toMatchObject({ family: 'Italian Game', color: 'white', games: 16 })
    expect(strengths[0].pointsDiff).toBeCloseTo(6, 6)
  })

  it('returns an empty diagnosis for a player without games', async () => {
    const result = await diagnose([])

    expect(result).toMatchObject({ gamesAnalyzed: 0, openings: [], weaknesses: [], strengths: [], lead: null, nextStep: null, firstGameAt: null, lastGameAt: null })
  })
})

describe('DiagnoseOpenings — related course (no course for the opening itself)', () => {
  // Queen's Gambit Declined, Exchange Variation: 4.cxd5 exd5, the Carlsbad structure.
  const QGD_EXCHANGE = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'cxd5', 'exd5', 'Bg5', 'c6']
  const QGD_ORTHODOX = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O']
  // Tarrasch: the same exchange, but Black's c-pawn is on c5 (an isolated pawn, not Carlsbad).
  const TARRASCH = ['d4', 'd5', 'c4', 'e6', 'Nc3', 'c5', 'cxd5', 'exd5', 'Nf3', 'Nc6']
  const SLAV = ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5']
  const caroKannExchange = freeCourse({
    slug: 'caro-kann-trocas-equilibrado',
    name: 'Caro-Kann, Variante das Trocas',
    family: 'caro-kann-trocas',
    style: 'BALANCED',
    studentColor: 'white',
    lines: [
      ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'Bf4', 'e6'],
      ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nf6', 'c3', 'Bg4'],
    ],
  })
  const caroKannForBlack = freeCourse({
    slug: 'caro-kann-pretas',
    name: 'Defesa Caro-Kann',
    family: null,
    style: null,
    studentColor: 'black',
    lines: [
      ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Bf5'],
      ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'],
    ],
  })

  it('suggests the Caro-Kann Exchange (White) for a Queen\'s Gambit Declined with the exchange played with Black: the same structure, colors reversed', async () => {
    const games = times(16, () => game("Queen's Gambit Declined", 'black', 'loss', QGD_EXCHANGE))

    const [weak] = (await diagnose(games, [sicilianCourse, caroKannExchange])).weaknesses

    expect(weak.course).toBeNull()
    expect(weak.relatedCourse).toEqual({
      slug: 'caro-kann-trocas-equilibrado',
      name: 'Caro-Kann, Variante das Trocas',
      family: 'caro-kann-trocas',
      style: 'BALANCED',
      language: 'pt',
      kinship: 'reversed-carlsbad',
    })
  })

  it('reads the family as Chess.com writes it too ("Queens Gambit")', async () => {
    const games = times(16, () => game('Queens Gambit', 'black', 'loss', QGD_EXCHANGE))

    const [weak] = (await diagnose(games, [caroKannExchange], { platform: 'chesscom' })).weaknesses

    expect(weak.relatedCourse?.kinship).toBe('reversed-carlsbad')
  })

  it('does not suggest it when most games never reach the Carlsbad structure', async () => {
    const games = [
      ...times(5, () => game("Queen's Gambit Declined", 'black', 'loss', QGD_EXCHANGE)),
      ...times(11, () => game("Queen's Gambit Declined", 'black', 'loss', QGD_ORTHODOX)),
    ]

    const [weak] = (await diagnose(games, [caroKannExchange])).weaknesses

    expect(weak.relatedCourse).toBeNull()
  })

  it('does not take the Tarrasch (c5 instead of c6) for a Carlsbad', async () => {
    const games = times(16, () => game("Queen's Gambit Declined", 'black', 'loss', TARRASCH))

    const [weak] = (await diagnose(games, [caroKannExchange])).weaknesses

    expect(weak.relatedCourse).toBeNull()
  })

  it('does not suggest a related course for the wrong side of the structure', async () => {
    // With White in the exchange QGD the player has the d4-e3 side: the Caro-Kann Exchange
    // course teaches the c3-d4 side, so it is not the same structure for this player.
    const games = times(16, () => game("Queen's Gambit Declined", 'white', 'loss', QGD_EXCHANGE))

    const [weak] = (await diagnose(games, [caroKannExchange])).weaknesses

    expect(weak.relatedCourse).toBeNull()
  })

  it('suggests a Caro-Kann for Black to a Slav player, and only when the catalog has one', async () => {
    const games = times(16, () => game('Slav Defense', 'black', 'loss', SLAV))

    const [without] = (await diagnose(games, [caroKannExchange])).weaknesses
    const [withIt] = (await diagnose(games, [caroKannExchange, caroKannForBlack])).weaknesses

    expect(without.relatedCourse).toBeNull()
    expect(withIt.relatedCourse).toMatchObject({ slug: 'caro-kann-pretas', kinship: 'caro-slav' })
  })

  it('suggests nothing for an opening without a true relative (the English Opening)', async () => {
    const english = ['c4', 'e5', 'Nc3', 'Nf6', 'g3', 'd5', 'cxd5', 'Nxd5']
    const games = times(16, () => game('English Opening', 'white', 'loss', english))

    const [weak] = (await diagnose(games, [sicilianCourse, caroKannExchange, caroKannForBlack])).weaknesses

    expect(weak.course).toBeNull()
    expect(weak.relatedCourse).toBeNull()
  })

  it('does not look for a relative when the opening has its own course', async () => {
    const games = times(16, () => game('Sicilian Defense', 'black', 'loss', SICILIAN))

    const [weak] = (await diagnose(games, [sicilianCourse, caroKannExchange])).weaknesses

    expect(weak.course).not.toBeNull()
    expect(weak.relatedCourse).toBeNull()
  })
})

describe('DiagnoseOpenings — players without any weakness (simulated)', () => {
  // Openings of a typical 200-game sample: how many of each, with White and with Black.
  const PLAYER: [string, PieceColor, number][] = [
    ['A', 'white', 46],
    ['B', 'black', 38],
    ['C', 'black', 27],
    ['D', 'white', 22],
    ['E', 'white', 15],
    ['F', 'black', 11],
    ['G', 'white', 8],
    ['H', 'black', 5],
  ]
  const PLAYERS = 1000

  // How many players hear a claim when their true strength is `form` points off the rating and
  // White is worth `whiteEdge` points the ratings do not know about.
  async function claims({ form = 0, whiteEdge = 0 }) {
    let state = 20261224
    const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32
    let accused = 0
    let praised = 0
    for (let player = 0; player < PLAYERS; player++) {
      const games = PLAYER.flatMap(([family, color, n]) =>
        times(n, () => {
          const opponent = 1500 + Math.round((random() - 0.5) * 200)
          const truth = expectedScore(1500 + form + (color === 'white' ? whiteEdge : -whiteEdge), opponent)
          const draws = 0.1 * Math.min(truth, 1 - truth)
          const roll = random()
          return game(family, color, roll < truth - draws / 2 ? 'win' : roll < truth + draws / 2 ? 'draw' : 'loss', [family], { opponent })
        }),
      )
      const { weaknesses, strengths } = await diagnose(games)
      if (weaknesses.length > 0) accused++
      if (strengths.length > 0) praised++
    }
    return { accused: accused / PLAYERS, praised: praised / PLAYERS }
  }

  it('accuses or praises at most 5% of them', async () => {
    const { accused, praised } = await claims({})

    expect(accused + praised).toBeLessThanOrEqual(0.05)
  }, 60_000)

  it('still accuses at most 5% when they are a bit out of form and White has its usual edge', async () => {
    const { accused } = await claims({ form: -30, whiteEdge: 15 })

    expect(accused).toBeLessThanOrEqual(0.05)
  }, 60_000)
})

describe('DiagnoseOpenings — what it opens with and the next step', () => {
  const FRENCH_EXCHANGE = ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5']
  const FRENCH_ADVANCE = ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6']
  const frenchCourse = freeCourse({
    slug: 'defesa-francesa-equilibrado',
    name: 'Defesa Francesa — Equilibrado',
    family: 'defesa-francesa',
    style: 'BALANCED',
    studentColor: 'black',
    lines: [FRENCH_EXCHANGE, FRENCH_ADVANCE],
  })
  const londonCourse = freeCourse({
    slug: 'sistema-londres',
    name: 'Sistema Londres',
    family: null,
    style: null,
    studentColor: 'white',
    lines: [['d4', 'd5', 'Bf4', 'e6', 'e3']],
  })
  const LONDON = ['d4', 'd5', 'Bf4', 'e6', 'e3']
  const atPar = (n: number, family: string, color: PieceColor, moves: string[]) => [
    ...times(Math.floor(n / 2), () => game(family, color, 'win', moves)),
    ...times(Math.ceil(n / 2), () => game(family, color, 'loss', moves)),
  ]

  it('without a proven weakness or strength, opens with the fact of the most played opening', async () => {
    const { lead, weaknesses } = await diagnose([
      ...atPar(53, 'French Defense', 'black', FRENCH_ADVANCE),
      ...atPar(20, 'Italian Game', 'white', ITALIAN),
    ])

    expect(weaknesses).toEqual([])
    expect(lead).toMatchObject({ kind: 'fact', opening: { family: 'French Defense', color: 'black', games: 53 } })
  })

  it('does not open with the games of unknown opening when there is another', async () => {
    const { lead } = await diagnose([...atPar(12, 'Unknown', 'white', ['a4']), ...atPar(4, 'French Defense', 'black', FRENCH)])

    expect(lead?.opening.family).toBe('French Defense')
  })

  it('opens the lesson of the position where the player leaves the course, not the first one', async () => {
    const games = atPar(12, 'French Defense', 'black', ['e4', 'e6', 'd4', 'd5', 'e5', 'Bd7'])

    const { lead, nextStep } = await diagnose(games, [londonCourse, frenchCourse])

    expect(lead?.kind).toBe('fact')
    expect(nextStep).toEqual({
      course: { slug: frenchCourse.slug, name: frenchCourse.name, family: 'defesa-francesa', style: 'BALANCED', language: 'pt' },
      lesson: { id: 'defesa-francesa-equilibrado-l2', number: 2, title: 'Lição 2' },
      reason: { kind: 'deviation' },
    })
  })

  it('opens the first lesson of the opening\'s own course when there is no habit to fix', async () => {
    const { nextStep } = await diagnose(atPar(12, 'French Defense', 'black', FRENCH_ADVANCE), [londonCourse, frenchCourse])

    expect(nextStep).toMatchObject({ lesson: { id: 'defesa-francesa-equilibrado-l1' }, reason: { kind: 'same-opening', games: 12, of: 12 } })
  })

  it('else goes to another opening the player has, then to the first move they make or face', async () => {
    const sicilians = atPar(20, 'Sicilian Defense', 'black', SICILIAN)
    const catalog = [londonCourse, frenchCourse]

    const alsoPlayed = await diagnose([...sicilians, ...atPar(6, 'London System', 'white', LONDON)], catalog)
    expect(alsoPlayed.nextStep).toMatchObject({
      course: { slug: 'sistema-londres' },
      lesson: { id: 'sistema-londres-l1' },
      reason: { kind: 'also-played', family: 'London System', color: 'white', games: 6 },
    })

    // A Sicilian player faces 1.e4, and the French course answers 1.e4.
    const firstMove = await diagnose([...sicilians, ...atPar(4, 'English Opening', 'white', ['c4', 'e5'])], catalog)
    expect(firstMove.nextStep).toMatchObject({
      course: { slug: frenchCourse.slug },
      reason: { kind: 'first-move', move: 'e4', color: 'black', games: 20, of: 20 },
    })

    const nothingAlike = await diagnose(atPar(10, 'English Opening', 'white', ['c4', 'e5']), catalog)
    expect(nothingAlike.nextStep).toMatchObject({ course: { slug: 'sistema-londres' }, reason: { kind: 'catalog' } })
  })

  it('prefers the course in the language of the visitor when two fit the same', async () => {
    const english = { ...frenchCourse, slug: 'french-defence', language: 'en' as const }
    const games = atPar(12, 'French Defense', 'black', FRENCH_ADVANCE)

    const inEnglish = await diagnose(games, [frenchCourse, english], { language: 'en' })
    const inSpanish = await diagnose(games, [frenchCourse, english], { language: 'es' })

    expect(inEnglish.nextStep?.course).toMatchObject({ slug: 'french-defence', language: 'en' })
    expect(inSpanish.nextStep?.course).toMatchObject({ slug: frenchCourse.slug, language: 'pt' })
  })

  it('never sends to a locked lesson: the course page is the door when none is open', async () => {
    const locked: CatalogCourse = { ...frenchCourse, lessons: frenchCourse.lessons.map((lesson) => ({ ...lesson, open: false })) }

    const { nextStep } = await diagnose(atPar(12, 'French Defense', 'black', ['e4', 'e6', 'd4', 'd5', 'e5', 'Bd7']), [locked])

    expect(nextStep).toMatchObject({ course: { slug: frenchCourse.slug }, lesson: null, reason: { kind: 'same-opening' } })
  })
})
