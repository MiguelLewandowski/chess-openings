import { positionKey } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { STARTING_FEN } from '../chess/types'
import { bookOf, repertoireCourse } from '../course'
import { coverageOf } from '../coverage'
import { readBase } from '../draft/base'
import { DEFAULT_DRAFT, RepertoireBuilder, type DraftNode, type DraftOptions, type LineEnd } from '../draft/build'
import { planChapters, type DraftChapter } from '../draft/chapters'
import { namesFrom, parseOpeningsTsv } from '../draft/names'
import { renderRepertoire } from '../draft/render'
import type { Explorer } from '../measure'
import { playLine, readRepertoireText } from '../pgn/lines'
import { mainline } from '../pgn/read'
import type { Engine } from '../sources/engine'
import type { ExplorerResult } from '../sources/explorer'
import { ratingBuckets, ratingLabel } from '../sources/explorer'

const fenAfter = (line: string) => playLine(line).fen
const keyAfter = (line: string) => positionKey(fenAfter(line))

type Scores = [san: string, cp: number][]

// The engine's answers by the moves that lead to each position (scores from White's side). A
// position nobody described is worth `fallback`, with any legal move as the best one.
function engineOf(positions: Record<string, Scores>, fallback = 20): Engine {
  const byKey = new Map(Object.entries(positions).map(([line, moves]) => [keyAfter(line), moves]))
  return {
    name: 'fake',
    analyse: async (fen, multiPv) => {
      const moves: Scores = byKey.get(positionKey(fen)) ?? new Chess(fen).moves().slice(0, 1).map((san) => [san, fallback])
      return { source: 'fake', depth: 20, lines: moves.slice(0, multiPv).map(([san, cp]) => ({ san: [san], cp, mate: null })) }
    },
    close: async () => {},
  }
}

// What players answer, by share, out of 100.000 games.
function explorerOf(amateurs: Record<string, Record<string, number>>, masters: typeof amateurs = {}): Explorer {
  const index = (db: typeof amateurs) =>
    new Map(
      Object.entries(db).map(([line, shares]): [string, ExplorerResult] => [
        keyAfter(line),
        { total: 100_000, opening: null, moves: Object.entries(shares).map(([san, share]) => ({ san, share, games: 100_000 * share, scoreForMover: 0.5 })) },
      ]),
    )
  const dbs = { amateurs: index(amateurs), masters: index(masters) }
  return { query: async (fen, db) => dbs[db].get(positionKey(fen)) ?? null }
}

const START = ['e4', 'e5', 'Bc4']
const BISHOP = '1.e4 e5 2.Bc4'

const builderOf = (engine: Engine, explorer: Explorer, options: Partial<DraftOptions> = {}, base = new Map<string, string>()) =>
  new RepertoireBuilder(engine, explorer, 'w', base, { ...DEFAULT_DRAFT, ...options })

function childOf(nodes: DraftNode[], ...sans: string[]): DraftNode {
  let current = nodes.find((n) => n.san === sans[0])!
  for (const san of sans.slice(1)) current = current.children.find((n) => n.san === san)!
  return current
}

function pathOf(root: DraftNode): DraftNode[] {
  return root.children[0] ? [root, ...pathOf(root.children[0])] : [root]
}

describe('RepertoireBuilder: where the budget goes', () => {
  // 2...Cf6 leads to 60% of the games; 2...d6 is rare on its own but common enough in the game.
  const explorer = explorerOf({
    [BISHOP]: { Nf6: 0.95, d6: 0.04, a6: 0.01 },
    '1.e4 e5 2.Bc4 a6 3.Cf3': { h6: 0.06, d6: 0.94 },
  })
  const engine = engineOf({ [`${BISHOP} a6`]: [['Nf3', 20]] })

  it('should answer a 4% reply at move 1 and skip a 6% reply inside a 1% line', async () => {
    const builder = builderOf(engine, explorer)
    await builder.build(START)
    expect(builder.book.has(keyAfter(`${BISHOP} d6`))).toBe(true)
    expect(builder.book.has(keyAfter(`${BISHOP} a6 3.Cf3 d6`))).toBe(true)
    expect(builder.book.has(keyAfter(`${BISHOP} a6 3.Cf3 h6`))).toBe(false)
  })

  it('should add up two move orders to one position, and spend one answer on it', async () => {
    const builder = builderOf(
      engineOf({ '1.d4 Cf6': [['Nf3', 20]], '1.d4 e6': [['Nf3', 20]], '1.d4 Cf6 2.Cf3 e6': [['e3', 20]] }),
      explorerOf({
        '1.d4': { Nf6: 0.6, e6: 0.4 },
        '1.d4 Cf6 2.Cf3': { e6: 0.5, d5: 0.5 },
        '1.d4 e6 2.Cf3': { Nf6: 0.5, d5: 0.5 },
      }),
      { budget: 3 },
    )
    const roots = await builder.build(['d4'])
    // 0,6 × 0,5 + 0,4 × 0,5 beats 1...Cf6 2.Cf3 d5 on its own (0,3).
    expect([...builder.book.keys()]).toEqual([keyAfter('1.d4 Cf6'), keyAfter('1.d4 e6'), keyAfter('1.d4 Cf6 2.Cf3 e6')])
    expect(childOf(roots, 'd4', 'Nf6', 'Nf3', 'e6').reach).toBeCloseTo(0.5)
    // Taught in the more common order; the other one points there.
    expect(childOf(roots, 'd4', 'Nf6', 'Nf3', 'e6', 'e3').joins).toBeNull()
    expect(childOf(roots, 'd4', 'e6', 'Nf3', 'Nf6', 'e3').joins).toBe(keyAfter('1.d4 Cf6 2.Cf3 e6'))
  })

  // Every position has the same four replies, so there is always more to answer than budget.
  const endless: Explorer = {
    query: async (fen, db) => {
      if (db === 'masters') return null
      const moves = new Chess(fen).moves().slice(0, 4)
      return { total: 100_000, opening: null, moves: moves.map((san, i) => ({ san, share: [0.4, 0.3, 0.2, 0.1][i], games: 1000 * (4 - i), scoreForMover: 0.5 })) }
    },
  }

  it('should spend exactly the budget, and a smaller budget should be the start of a bigger one', async () => {
    const [small, big] = [builderOf(engineOf({}), endless, { budget: 10 }), builderOf(engineOf({}), endless, { budget: 20 })]
    await small.build(START)
    await big.build(START)
    expect(small.book.size).toBe(10)
    expect([...big.book].slice(0, 10)).toEqual([...small.book])
  })

  it('should only hold positions that its own answers lead to', async () => {
    const builder = builderOf(engineOf({}), endless, { budget: 25 })
    const roots = await builder.build(START)
    const reached = new Set<string>()
    const visit = (n: DraftNode) => {
      if (n.origin) reached.add(positionKey(n.fenBefore))
      n.children.forEach(visit)
    }
    roots.forEach(visit)
    expect(reached).toEqual(new Set(builder.book.keys()))
  })
})

describe('RepertoireBuilder: our move', () => {
  const only = (reply: string) => explorerOf({ '1.d4': { [reply]: 1 } })
  const moveAgainst = async (reply: string, line: string, engine: Engine, options: Partial<DraftOptions>, base?: Map<string, string>) => {
    const builder = builderOf(engine, only(reply), options, base)
    await builder.build(['d4'])
    return builder.book.get(keyAfter(line))
  }

  it('should play the scheme while it costs little and does not leave us worse', async () => {
    const against = (bf4: number) => engineOf({ '1.d4 c5': [['d5', 67]], '1.d4 c5 2.Bf4': [['cxd4', bf4]] })
    const options = { system: ['Bf4'] }
    expect(await moveAgainst('c5', '1.d4 c5', against(7), options)).toBe('Bf4') // costs 60
    expect(await moveAgainst('c5', '1.d4 c5', against(-13), options)).toBe('d5') // costs 80
    expect(await moveAgainst('c5', '1.d4 c5', against(-5), options)).toBe('d5') // costs 72, but we are worse
  })

  it('should play the best move once the opponent went wrong, scheme or not', async () => {
    const engine = engineOf({ '1.d4 e5': [['dxe5', 120]], '1.d4 e5 2.Bf4': [['exf4', 110]] })
    expect(await moveAgainst('e5', '1.d4 e5', engine, { system: ['Bf4'] })).toBe('dxe5')
  })

  it('should keep the approved repertoire before anything else', async () => {
    const engine = engineOf({ '1.d4 e5': [['dxe5', 120]] })
    expect(await moveAgainst('e5', '1.d4 e5', engine, { system: ['Bf4'] }, new Map([[keyAfter('1.d4 e5'), 'e3']]))).toBe('e3')
  })

  it('should prefer what masters play among moves about as good', async () => {
    const builder = builderOf(
      engineOf({ [`${BISHOP} Bc5`]: [['Nf3', 30], ['c3', 20], ['Qg4', -50]] }),
      explorerOf({ [BISHOP]: { Bc5: 1 } }, { [`${BISHOP} Bc5`]: { c3: 0.6, Qg4: 0.3, Nf3: 0.1 } }),
    )
    await builder.build(START)
    expect(builder.book.get(keyAfter(`${BISHOP} Bc5`))).toBe('c3')
  })

  it('should refuse a base that answers one position in two ways, showing both lines', () => {
    const text = '# Curso\ncor: brancas\n\n## Um\n1.e4 e5 2.Bc4 Cf6 3.d3\n\n## Dois\n1.e4 Cf6 2.Bc4 e5 3.Cc3\n'
    expect(() => readBase(text, 'w')).toThrow(/1\.e4 e5 2\.Bc4 Cf6 3\.d3\n.*1\.e4 Cf6 2\.Bc4 e5 3\.Cc3/)
    expect(readBase(text.replace('3.Cc3', '3.d3'), 'w').get(keyAfter(`${BISHOP} Cf6`))).toBe('d3')
  })
})

describe('RepertoireBuilder: where a main line stops', () => {
  // 1.e4 e5 2.Cf3 Cc6 3.Bc4 Bc5 4.O-O: castled, quiet, nothing pending.
  const ITALIAN = '1.e4 e5 2.Cf3 Cc6 3.Bc4'
  const finish = async (engine: Engine, explorer: Explorer, line: string, options: Partial<DraftOptions> = {}) => {
    const builder = builderOf(engine, explorer, { budget: 0, ...options })
    const roots = await builder.build(playLine(line).sans)
    const path = pathOf(roots[0])
    const end = await builder.finish(path)
    return { end, sans: path.map((n) => n.san) }
  }
  const reply = { [ITALIAN]: { Bc5: 1 }, [`${ITALIAN} Bc5 4.O-O`]: { Nf6: 1 }, [`${ITALIAN} Bc5 4.O-O Cf6 5.d3`]: { d6: 1 } }
  const castles: Record<string, Scores> = { [`${ITALIAN} Bc5`]: [['O-O', 20]], [`${ITALIAN} Bc5 4.O-O Cf6`]: [['d3', 20]] }

  it('should go on while the king is stuck in the centre', async () => {
    const { end, sans } = await finish(engineOf(castles), explorerOf(reply), ITALIAN.replace(' 3.Bc4', ' 3.Cc3'))
    expect(sans.length).toBeGreaterThan(5)
    expect(end.reason === 'ceiling' || end.king !== 'center').toBe(true)

    const italian = await finish(engineOf(castles), explorerOf(reply), ITALIAN)
    expect(italian.sans.slice(5)).toEqual(['Bc5', 'O-O'])
    expect(italian.end).toMatchObject({ reason: 'ready', king: 'castled' })
  })

  it('should castle at the end when that costs little and contradicts nothing', async () => {
    const line = `${ITALIAN} Bc5 4.Cc3`
    const explorer = explorerOf({ [line]: { Nf6: 1 } })
    const engine = (d3: number) => engineOf({ [`${line} Cf6`]: [['d3', d3]] }) // castling is worth 20
    const good = await finish(engine(40), explorer, line)
    expect(good.sans.slice(7)).toEqual(['Nf6', 'O-O'])
    expect(good.end).toMatchObject({ reason: 'ready', king: 'castled' })

    const dear = await finish(engine(60), explorer, line)
    expect(dear.sans).toHaveLength(7)
    expect(dear.end).toMatchObject({ reason: 'ready', king: 'free' })

    // A second reply, less common, where castling is good.
    const second = explorerOf({ [line]: { Nf6: 0.8, d6: 0.2 } })
    expect((await finish(engine(60), second, line)).sans.slice(7)).toEqual(['d6', 'O-O'])

    const builder = builderOf(engine(40), explorer, { budget: 0 }, new Map([[keyAfter(`${line} Cf6`), 'd3']]))
    const path = pathOf((await builder.build(playLine(line).sans))[0])
    expect((await builder.finish(path)).king).toBe('free')
  })

  it('should go on to the castling in the lesson that opens the course, or stay where it was', async () => {
    const line = `${ITALIAN} Bc5 4.Cc3`
    const explorer = explorerOf({ [line]: { Nf6: 1 }, [`${line} Cf6 5.d3`]: { d6: 1 } })
    const engine = engineOf({ [`${line} Cf6`]: [['d3', 60]] })
    const run = async (maxPlies: number) => {
      const builder = builderOf(engine, explorer, { budget: 0, maxPlies })
      const path = pathOf((await builder.build(playLine(line).sans))[0])
      const end = await builder.finish(path, true)
      return { end, sans: path.slice(7).map((n) => n.san) }
    }
    expect(await run(24)).toMatchObject({ sans: ['Nf6', 'd3', 'd6', 'O-O'], end: { king: 'castled' } })
    expect(await run(10)).toMatchObject({ sans: [], end: { reason: 'ready', king: 'free' } })
  })

  it('should not stop in the middle of an exchange', async () => {
    const pending = { ...castles, [`${ITALIAN} Bc5 4.O-O`]: [['Bxf2+', -80], ['Nf6', 20]] as Scores }
    const { sans } = await finish(engineOf(pending), explorerOf(reply), ITALIAN)
    expect(sans.slice(5, 9)).toEqual(['Bc5', 'O-O', 'Nf6', 'd3'])
  })

  it('should not stop where the usual reply sets a trap many fall into', async () => {
    const line = `${ITALIAN} Bc5 4.O-O Cf6`
    const engine = engineOf({ ...castles, [line]: [['d3', 20], ['Nxe5', -100]] })
    const trap = explorerOf({ ...reply, [line]: { d3: 0.7, Nxe5: 0.3 } })
    const { sans, end } = await finish(engine, trap, ITALIAN)
    expect(sans.slice(5, 9)).toEqual(['Bc5', 'O-O', 'Nf6', 'd3'])
    expect(end.reason).toBe('ready')
  })

  it('should show the answer to a common reply that has a single good move', async () => {
    const line = `${ITALIAN} Bc5 4.O-O`
    const engine = engineOf({ ...castles, [`${line} d5`]: [['exd5', 100], ['Bxd5', -60]] })
    const { sans } = await finish(engine, explorerOf({ ...reply, [line]: { Nf6: 0.85, d5: 0.15 } }), ITALIAN)
    expect(sans.slice(5, 9)).toEqual(['Bc5', 'O-O', 'd5', 'exd5'])
  })

  it('should only take a variation to the end of the exchange', async () => {
    const line = '1.e4 e5 2.Cf3 Cc6 3.Cxe5'
    const engine = engineOf({ [line]: [['Nxe5', 300], ['d6', 310]], [`${line} Cxe5`]: [['d4', 300]] })
    const builder = builderOf(engine, explorerOf({ [line]: { Nxe5: 1 } }), { budget: 0 })
    const path = pathOf((await builder.build(playLine(line).sans))[0])
    await builder.settle(path)
    expect(path.slice(5).map((n) => n.san)).toEqual(['Nxe5', 'd4'])
    await builder.settle(path)
    expect(path).toHaveLength(7)
  })

  it('should stop at the ceiling whatever happens', async () => {
    const { sans, end } = await finish(engineOf({}, -100), explorerOf({}), ITALIAN, { maxPlies: 9 })
    expect(sans).toHaveLength(9)
    expect(end.reason).toBe('ceiling')
  })

  it('should follow a punishment until the material is safe for two moves', async () => {
    const line = '1.e4 e5 2.Cf3 f6 3.Cxe5 a6 4.Cf3 h6 5.d4 b6'
    const engine = engineOf({
      '1.e4 e5 2.Cf3': [['Nc6', 20]],
      '1.e4 e5 2.Cf3 f6': [['Nxe5', 150]],
      '1.e4 e5 2.Cf3 f6 3.Cxe5 a6': [['Nf3', 150]],
      '1.e4 e5 2.Cf3 f6 3.Cxe5 a6 4.Cf3 h6': [['d4', 150]],
      [line]: [['c4', 150]],
    })
    const explorer = explorerOf({
      '1.e4 e5 2.Cf3': { f6: 1 },
      '1.e4 e5 2.Cf3 f6 3.Cxe5': { a6: 1 },
      '1.e4 e5 2.Cf3 f6 3.Cxe5 a6 4.Cf3': { h6: 1 },
      '1.e4 e5 2.Cf3 f6 3.Cxe5 a6 4.Cf3 h6 5.d4': { b6: 1 },
    })
    const builder = builderOf(engine, explorer, { budget: 1 })
    const path = pathOf((await builder.build(['e4', 'e5', 'Nf3']))[0])
    expect(path[3].mistake).toEqual({ gainCp: 130, evalAfterCp: 150 })
    expect((await builder.finish(path)).reason).toBe('material')
    expect(path.slice(3).map((n) => n.san)).toEqual(['f6', 'Nxe5', 'a6', 'Nf3', 'h6', 'd4'])
  })
})

describe('RepertoireBuilder in the tactical and balanced styles', () => {
  // Against 2...Bc5 the engine rates 3.Cf3 and 3.c3 about the same and masters prefer 3.c3.
  // After 3.Cf3, though, 40% of amateurs answer 3...f6?, which loses material (3...d6 is
  // the sound reply); after 3.c3 everybody plays a sound move.
  const BC5 = `${BISHOP} Bc5`
  const engine = engineOf({
    [BC5]: [['c3', 35], ['Nf3', 30]],
    [`${BC5} 3.c3`]: [['Nf6', 35]],
    [`${BC5} 3.c3 Cf6`]: [['d4', 35]],
    [`${BC5} 3.Cf3`]: [['d6', 30]],
    [`${BC5} 3.Cf3 d6`]: [['c3', 30]],
    [`${BC5} 3.Cf3 f6`]: [['Nxe5', 230]],
  })
  const explorer = explorerOf(
    { [BISHOP]: { Bc5: 1 }, [`${BC5} 3.c3`]: { Nf6: 1 }, [`${BC5} 3.Cf3`]: { d6: 0.6, f6: 0.4 } },
    { [BC5]: { c3: 0.9, Nf3: 0.1 } },
  )
  const ours = async (options: Partial<DraftOptions>) => childOf(await builderOf(engine, explorer, options).build(START), 'e4', 'e5', 'Bc4', 'Bc5').children[0]

  it('should keep the masters move in the solid style', async () => {
    expect((await ours({ style: 'solid' })).san).toBe('c3')
  })

  it('should pick the move where real opponents go wrong most often, and say why', async () => {
    const move = await ours({ style: 'tactical' })
    expect(move.san).toBe('Nf3')
    // 40% of the games give away 2.00 → 0.80 of a pawn on average.
    expect(move.trapCp).toBe(80)
    expect(move.children.find((n) => n.san === 'f6')?.mistake).not.toBeNull()
  })

  it('should only leave the masters move for a clear gain in the balanced style', async () => {
    expect(await ours({ style: 'balanced', minTacticalGainCp: 40 })).toMatchObject({ san: 'Nf3', trapCp: 80 })
    expect(await ours({ style: 'balanced', minTacticalGainCp: 100 })).toMatchObject({ san: 'c3', trapCp: null })
  })
})

describe('planChapters + renderRepertoire', () => {
  const names = namesFrom(
    parseOpeningsTsv("eco\tname\tpgn\nC24\tBishop's Opening: Berlin Defense\t1. e4 e5 2. Bc4 Nf6\nC23\tBishop's Opening\t1. e4 e5 2. Bc4\n"),
  )
  const DONE: LineEnd = { reason: 'ready', nextMoveErrorRate: null, king: 'castled' }
  // Players find 3.d3 easily, and mostly go wrong against the rarer 2...Bc5.
  const amateurs = {
    [BISHOP]: { Nf6: 0.5, Bc5: 0.3, Qh4: 0.1, a6: 0.05, h6: 0.05 },
    [`${BISHOP} Cf6 3.d3`]: { Nc6: 1 },
    [`${BISHOP} Cf6`]: { d3: 1 },
    [`${BISHOP} Bc5`]: { c3: 0.2, Qg4: 0.8 },
  }
  const engine = engineOf({
    [`${BISHOP} Cf6`]: [['d3', 20]],
    [`${BISHOP} Bc5`]: [['c3', 30], ['Qg4', -170]],
    [`${BISHOP} Dh4`]: [['Nf3', 250]],
    [`${BISHOP} a6`]: [['Nf3', 30]],
    [`${BISHOP} h6`]: [['Nf3', 30]],
  })

  async function plan(lessons: number, system: string[] = [], games: Record<string, Record<string, number>> = amateurs): Promise<DraftChapter[]> {
    const explorer = explorerOf(games)
    const roots = await builderOf(engine, explorer).build(START)
    return planChapters(roots, START.length, {
      lessons,
      student: 'w',
      system,
      names,
      players: '1200–1399',
      finish: async () => DONE,
      settle: async () => {},
      stats: (fen) => explorer.query(fen, 'amateurs'),
    })
  }

  it('should give each real choice a lesson and teach the small ones together', async () => {
    const titles = (await plan(4)).map((c) => c.title)
    expect(titles).toContain("Armadilha: 2...Dh4? — Bishop's Opening (C23)")
    expect(titles.some((t) => t.startsWith('2...a6 e 2...h6'))).toBe(false) // 2...Cf6 and 2...Bc5 are as small here
    expect(await plan(1)).toHaveLength(1)
  })

  it('should open the course with the scheme, or with the most common line, and never with a trap', async () => {
    const first = async (...args: Parameters<typeof plan>) => (await plan(...args))[0]
    // 2...Bc5 is worth more, but 2...Cf6 is what the student will see most.
    expect((await first(4)).lines[0].sans.slice(3, 5)).toEqual(['Nf6', 'd3'])
    expect((await first(4, ['Bc4', 'c3'])).lines[0].sans.slice(3, 5)).toEqual(['Bc5', 'c3'])
    const mostlyTrap = await first(4, [], { ...amateurs, [BISHOP]: { Qh4: 0.7, Nf6: 0.2, Bc5: 0.1 } })
    expect(mostlyTrap).toMatchObject({ mistake: false, quickStart: true })
  })

  it('should count the new answers of each lesson, and explain the trap', async () => {
    const chapters = await plan(4)
    expect(chapters.reduce((sum, c) => sum + c.decisions, 0)).toBe(6)
    const trap = chapters.find((c) => c.mistake)!
    expect(trap.lines[0].punishment).toBe(true)
    expect(trap.lines[0].note).toBe('2...Dh4? — 10,0% dos jogadores de 1200–1399 jogam; depois dele, +2.50 para nós')
  })

  describe('with move orders that lead to the same positions', () => {
    // 1...Cf6 2.Bf4 d5 and 1...d5 2.Bf4 Cf6 meet; after them Black plays c5 or e6, and 1...e6
    // only adds its first two moves.
    const games = {
      '1.d4': { d5: 0.5, Nf6: 0.35, e6: 0.15 },
      '1.d4 d5 2.Bf4': { Nf6: 0.6, c5: 0.4 },
      '1.d4 Cf6 2.Bf4': { d5: 0.7, g6: 0.3 },
      '1.d4 e6 2.Bf4': { d5: 1 },
      '1.d4 e6 2.Bf4 d5 3.e3': { Nf6: 1 },
      '1.d4 d5 2.Bf4 Cf6 3.e3': { c5: 0.5, e6: 0.5 },
      '1.d4 d5 2.Bf4 Cf6 3.e3 e6 4.Cf3': { c5: 0.5, Bd6: 0.5 },
      '1.d4 d5 2.Bf4 Cf6 3.e3 c5 4.c3': { Nc6: 0.6, Qb6: 0.4 },
      '1.d4 d5 2.Bf4 c5 3.e3': { Nc6: 0.6, cxd4: 0.4 },
      '1.d4 Cf6 2.Bf4 g6 3.e3': { Bg7: 1 },
    }
    const scheme = ['Bf4', 'e3', 'c3', 'Nf3', 'exd4', 'Bg3', 'Nbd2', 'Qb3']
    const draft = async (lessons: number) => {
      const explorer = explorerOf(games)
      const builder = builderOf(engineOf({}), explorer, { system: scheme })
      const roots = await builder.build(['d4'])
      const chapters = await planChapters(roots, 1, { lessons, student: 'w', system: [], names, players: '', finish: async () => DONE, settle: async () => {}, stats: (fen) => explorer.query(fen, 'amateurs') })
      return { chapters, book: builder.book }
    }

    it('should not give two lessons the same main line, nor one with almost nothing new', async () => {
      for (const lessons of [2, 4, 8]) {
        const { chapters, book } = await draft(lessons)
        const mains = chapters.map((c) => c.lines[0].sans.join(' '))
        expect(new Set(mains).size).toBe(mains.length)
        // 1...e6 is a first move of its own: no other lesson could take it in.
        expect(chapters.filter((c) => !c.quickStart && c.decisions < 3).map((c) => c.title).filter((t) => t !== '1...e6')).toEqual([])

        // Nothing is lost on the way: every answer is still in some lesson.
        const text = renderRepertoire({ name: 'x', student: 'w', ratings: '1200-1400', chapters, settings: [] })
        const written = bookOf(repertoireCourse(readRepertoireText(text)), 'written')
        written.delete(positionKey(STARTING_FEN)) // 1.d4 is the opening itself
        expect(written).toEqual(book)
        expect(chapters.reduce((total, c) => total + c.decisions, 0)).toBe(book.size)
      }
    })
  })

  it('should write a .txt the generator reads back, with the quick start marked', async () => {
    const chapters = await plan(4)
    const text = renderRepertoire({ name: 'Abertura do Bispo', student: 'w', ratings: '1200-1400', chapters, settings: ['teste'] })
    expect(text).toContain('1.e4 e5 2.Bc4 Dh4 3.Cf3')

    const back = readRepertoireText(text)
    expect(back.studyName).toBe('Abertura do Bispo')
    expect(back.ratings).toBe('1200-1400')
    expect(back.chapters.map((c) => c.quickStart)).toEqual(chapters.map((c) => c.quickStart))
    expect(back.chapters[0].quickStart).toBe(true)
    // The first lesson is the only one that gets the student to a second answer.
    expect(mainline(back.chapters[0]).slice(3).map((n) => n.san)).toEqual(['Nf6', 'd3', 'Nc6', expect.any(String)])
  })

  it('should cover what a hand count says', async () => {
    const text = renderRepertoire({ name: 'x', student: 'w', ratings: '1200-1400', chapters: await plan(4), settings: [] })
    const book = bookOf(repertoireCourse(readRepertoireText(text)), 'written')
    const { atMove, movesPerGame } = await coverageOf(book, fenAfter(BISHOP), 'w', (fen) => explorerOf(amateurs).query(fen, 'amateurs'))
    expect(atMove.get(3)).toBeCloseTo(1)
    expect(atMove.get(4)).toBeCloseTo(0.5)
    expect(movesPerGame).toBeCloseTo(1.5)
  })
})

describe('ratingBuckets', () => {
  it('should map a range to the Lichess explorer buckets', () => {
    expect(ratingBuckets('1000-1600')).toEqual([1000, 1200, 1400])
    expect(ratingBuckets('1600-2200')).toEqual([1600, 1800, 2000])
    expect(() => ratingBuckets('1600-1000')).toThrow()
    expect(ratingLabel(ratingBuckets('1000-1600'))).toBe('1000–1599')
    expect(ratingLabel([400])).toBe('400–999')
  })
})
