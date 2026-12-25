import { buildRepertoire, positionKey, readRepertoire, type PositionTable } from '@chess-openings/domain'
import { PositionTableQuery, storePositionTable } from '../src/infrastructure/position-table'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

const START = positionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')
const D4 = 'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -'
const E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -'

const table = (over: Partial<PositionTable> = {}): PositionTable => ({
  readAt: '2026-12-25T12:00:00.000Z',
  positions: [
    { key: START, band: 'FROM_1000', games: 1000, cost: null, moves: [{ san: 'e4', games: 664, next: E4 }, { san: 'd4', games: 217, next: D4 }] },
    { key: D4, band: 'FROM_1000', games: 5000, cost: 0.227, moves: [{ san: 'd5', games: 2700, next: 'after d5' }] },
    { key: START, band: 'FROM_1800', games: 900, cost: null, moves: [] },
  ],
  answers: [
    { key: D4, san: 'e5', loss: 0.9, reply: 'dxe5', facts: [] },
    { key: D4, san: 'd5', loss: 0, reply: null, facts: [{ kind: 'claims-center' }, { kind: 'guards', square: 'e4' }] },
  ],
  ...over,
})

describe('The table of positions (e2e)', () => {
  let ctx: TestContext

  beforeAll(async () => {
    ctx = await createTestApp()
  })
  beforeEach(() => resetDatabase(ctx.prisma))
  afterAll(() => ctx.app.close())

  it('gives back what was imported, one band at a time', async () => {
    await storePositionTable(ctx.prisma, table())
    const query = new PositionTableQuery(ctx.prisma)

    const { positions, readAt } = await query.frequencies('FROM_1000')
    expect([...positions.values()].sort((a, b) => a.games - b.games)).toEqual(table().positions.slice(0, 2).map(({ key, games, cost, moves }) => ({ key, games, cost, moves })))
    expect(readAt).toEqual(new Date('2026-12-25T12:00:00.000Z'))
    expect(await query.answers([D4, 'unknown'])).toEqual([table().answers[1], table().answers[0]])
  })

  it('replaces a position read again and keeps the others', async () => {
    await storePositionTable(ctx.prisma, table())
    await storePositionTable(ctx.prisma, table({ readAt: '2027-03-25T12:00:00.000Z', positions: [{ ...table().positions[1], games: 7000 }], answers: [{ ...table().answers[0], loss: 1.1 }] }))

    const query = new PositionTableQuery(ctx.prisma)
    const { positions, readAt } = await query.frequencies('FROM_1000')
    expect(positions.get(D4)?.games).toBe(7000)
    expect(positions.get(START)?.games).toBe(1000)
    // The page says when the numbers are from: the oldest among them.
    expect(readAt).toEqual(new Date('2026-12-25T12:00:00.000Z'))
    expect((await query.answers([D4])).map((a) => [a.san, a.loss])).toEqual([['d5', 0], ['e5', 1.1]])
  })

  it('does not hold on to an empty table: the import may come right after', async () => {
    const query = new PositionTableQuery(ctx.prisma)
    expect((await query.frequencies('FROM_1000')).positions.size).toBe(0)
    await storePositionTable(ctx.prisma, table())
    expect((await query.frequencies('FROM_1000')).positions.size).toBe(2)
  })

  it('tells who only has the French that 1.d4 is the gap', async () => {
    await storePositionTable(ctx.prisma, table())
    const { positions } = await new PositionTableQuery(ctx.prisma).frequencies('FROM_1000')
    const french = { course: 'francesa', startedAt: new Date(), order: 1, lessonId: 'l1', moves: [{ before: E4, after: 'after e6', san: 'e6', also: [], main: true }] }
    const { gaps } = readRepertoire({ color: 'black', depth: 1, frequencies: positions, answers: buildRepertoire([french], []) })
    expect(gaps).toMatchObject([{ key: D4, line: ['d4'], reach: 0.217, cost: 0.227 }])
  })
})
