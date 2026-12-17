import request from 'supertest'
import { randomUUID } from 'node:crypto'
import type { INestApplication } from '@nestjs/common'
import { BuildSafetyDrill, PUZZLE_DAILY_XP_CAP, PUZZLE_SOLVED_XP, exchangeGain, puzzleBand } from '@chess-openings/domain'
import { ChessBoardSafety } from '../src/infrastructure/services/chess-board-safety.service'
import { SAFETY_BUILD_BUDGET } from '../src/modules/safety/safety.service'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

// Golden puzzles from the Lichess database (the position before the opponent's move, the moves).
// 00BJm: 18...Qd5 leaves the bishop on e7 loose (Nxe7+ wins it) and the queen and knight hit g2.
const P00BJM = { lichessId: '00BJm', fen: 'r2q1rk1/1Q2bppp/p1N1p3/1p6/2pP1n2/2P5/PP3PPP/R4RK1 b - - 1 18', moves: 'd8d5 c6e7 g8h8 e7d5', themes: ['advantage', 'fork', 'hangingPiece', 'middlegame', 'short'], rating: 1142 }
// 0071K: before White's 38.Rxa7+, the pawn f5 is taken by g4 twice-attacked, once defended.
const P0071K = { lichessId: '0071K', fen: '3N1r2/6R1/kp6/p2pPp1Q/2pP2P1/2q5/2P5/2K5 w - - 0 38', moves: 'g7a7 a6a7 h5h7 a7a6', themes: ['crushing', 'defensiveMove', 'endgame', 'hangingPiece', 'short'], rating: 1132 }
// 0008Q: 64.Rf7 attacks the loose rook on f5; the puzzle's answer (Re5) takes nothing.
const P0008Q = { lichessId: '0008Q', fen: '8/4R3/1p2P3/p4r2/P6p/1P3Pk1/4K3/8 w - - 1 64', moves: 'e7f7 f5e5 e2f1 e5e6', themes: ['advantage', 'endgame', 'rookEndgame', 'short'], rating: 1393 }

const board = new ChessBoardSafety()
const build = new BuildSafetyDrill(board)
const source = (p: { fen: string; moves: string }) => ({ fen: p.fen, moves: p.moves.split(' ') })
const exchangeAt = (fen: string, color: 'w' | 'b', square: string) => board.exchanges(fen, color)?.find((e) => e.target.square === square)

describe('ChessBoardSafety (chess.js)', () => {
  it('finds a loose knight and a defended one', () => {
    const loose = exchangeAt('4k3/8/8/4n3/8/5N2/8/4K3 w - - 0 1', 'b', 'e5')
    expect(loose?.captures.map((c) => c.piece)).toEqual(['n'])
    expect(exchangeGain('n', loose?.captures.map((c) => c.piece) ?? [])).toBe(3)
    const guarded = exchangeAt('4k3/8/3p4/4n3/8/5N2/8/4K3 w - - 0 1', 'b', 'e5')
    expect(guarded).toMatchObject({ attackers: 1, defenders: 1 })
    expect(exchangeGain('n', guarded?.captures.map((c) => c.piece) ?? [])).toBe(0)
  })

  it('does not let a pinned pawn defend', () => {
    // The d6 pawn is pinned to the king on f8 by the bishop on b4: Nxe5 and nothing takes back.
    const e = exchangeAt('5k2/8/3p4/4n3/1B6/5N2/8/4K3 w - - 0 1', 'b', 'e5')
    expect(e?.captures.map((c) => c.square)).toEqual(['f3'])
  })

  it('lets the rook behind join the exchange (x-ray)', () => {
    // Rxe5 Rxe5 Rxe5: the knight falls only because the second rook backs up the first.
    const e = exchangeAt('4r1k1/8/8/4n3/8/8/4R3/4R1K1 w - - 0 1', 'b', 'e5')
    expect(e?.captures.map((c) => c.square)).toEqual(['e2', 'e8', 'e1'])
    expect(exchangeGain('n', e?.captures.map((c) => c.piece) ?? [])).toBe(3)
  })

  it('names an attacker that may not take: a pinned knight, the king facing a defended piece', () => {
    // The knight on f3 is pinned to the king on f1 by the rook on f8.
    expect(exchangeAt('5r1k/8/8/4n3/8/5N2/8/5K2 w - - 0 1', 'b', 'e5')).toMatchObject({ captures: [], attackers: 1, blocker: { square: 'f3', piece: 'n' } })
    // Kxd2 would walk into the bishop on a5.
    expect(exchangeAt('4k3/8/8/b7/8/8/3n4/4K3 w - - 0 1', 'b', 'd2')).toMatchObject({ captures: [], blocker: { square: 'e1', piece: 'k' } })
    expect(exchangeAt('4k3/8/8/4n3/8/5N2/8/4K3 w - - 0 1', 'b', 'e5')?.blocker ?? null).toBeNull()
  })

  it('sees an en passant capture', () => {
    expect(board.enPassant('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2')).toBe(true)
    expect(board.enPassant('4k3/8/8/3pP3/8/8/8/4K3 w - - 0 2')).toBe(false)
  })

  it('hands the move over to ask about the side to move, but not out of check', () => {
    expect(exchangeAt('4k3/8/8/4n3/8/5N2/8/4K3 b - - 0 1', 'b', 'e5')?.captures).toHaveLength(1)
    expect(board.exchanges('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1', 'w')).toBeNull()
  })

  it('turns golden puzzles into the expected questions', () => {
    expect(build.execute('win', source(P00BJM))).toMatchObject({ drill: { answer: ['e7'], studentColor: 'w' } })
    expect(build.execute('threat', source(P00BJM))).toMatchObject({ drill: { answer: ['g2'], lastMove: { san: 'Qd5' } } })
    expect(build.execute('protect', source(P0071K))).toMatchObject({ drill: { answer: ['f5'], studentColor: 'b' } })
    expect(build.execute('threat', source(P0008Q))).toMatchObject({ drill: { answer: ['f5'], lastMove: { san: 'Rf7' } } })
  })

  it('counts a defender behind another as one that takes back (x-ray)', () => {
    // ...Bxe5 Qxe5: the queen on c3 defends the rook only through the bishop that takes.
    const drill = build.execute('protect', { fen: '7k/8/8/4R3/3b4/2Q5/8/6K1 b - - 0 1', moves: ['h8g8', 'g1h1'] })
    if (!('drill' in drill)) throw new Error(drill.rejected)
    expect(drill.drill.pieces.find((p) => p.square === 'e5')).toMatchObject({ inDanger: true, gain: 2, defenders: 0, retakers: 1 })
  })

  it('drops the golden puzzles that would make a wrong question', () => {
    // 0008Q's solution (Re5) takes nothing: "take the loose piece" is not its lesson.
    expect(build.execute('win', source(P0008Q))).toEqual({ rejected: 'unclear' })
    // 0071K: after Rxa7+ the student is in check.
    expect(build.execute('win', source(P0071K))).toEqual({ rejected: 'check' })
    expect(build.execute('protect', source(P00BJM))).toEqual({ rejected: 'empty' })
  })
})

describe('SafetyController (e2e)', () => {
  let ctx: TestContext
  let app: INestApplication
  let token: string
  const auth = () => `Bearer ${token}`
  const http = () => request(app.getHttpServer())

  beforeAll(async () => {
    ctx = await createTestApp()
    app = ctx.app
  })

  beforeEach(async () => {
    await resetDatabase(ctx.prisma)
    const register = await http().post('/api/auth/register').send({ email: 'student@example.com', password: 'securepass123', name: 'Student' })
    token = register.body.token
  })

  afterAll(() => app.close())

  const addPuzzle = (p: typeof P00BJM, seed = 1000) =>
    ctx.prisma.puzzle.create({ data: { ...p, band: puzzleBand(p.rating), openingTags: [], seed, popularity: 95, nbPlays: 1000 } })
  // The answer comes a few seconds after the card was served.
  const servedAgo = (cardId: string, ms = 10_000) => ctx.prisma.safetyCard.update({ where: { id: cardId }, data: { servedAt: new Date(Date.now() - ms) } })
  const answer = (cardId: string, squares: string[], attemptId: string = randomUUID()) =>
    http().post(`/api/safety/${cardId}/attempts`).set('Authorization', auth()).send({ squares, attemptId })

  it('needs a session', async () => {
    expect((await http().get('/api/safety/next')).status).toBe(401)
  })

  it('has nothing to ask without puzzles', async () => {
    const res = await http().get('/api/safety/next').set('Authorization', auth())
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ card: null, dueLeft: 0 })
  })

  it('serves a question without its answer and grades it on the server', async () => {
    await addPuzzle(P00BJM)
    const next = await http().get('/api/safety/next').set('Authorization', auth())
    expect(next.body.card).toMatchObject({ kind: 'win', playerColor: 'white', lastMove: null })
    // The card id is a random cuid and may contain "e7" by chance; only the shown fields matter.
    expect(JSON.stringify({ ...next.body.card, id: undefined })).not.toContain('e7')

    const card = next.body.card.id as string
    expect((await answer(card, ['e7'])).status).toBe(400) // too fast
    await servedAgo(card)
    const attemptId = randomUUID()
    const res = await answer(card, ['e7'], attemptId)
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ result: 'solved', answer: ['e7'], missed: [], extra: [], xpEarned: PUZZLE_SOLVED_XP, intervalDays: 1 })
    expect(res.body.pieces.find((p: { square: string }) => p.square === 'e7')).toMatchObject({ inDanger: true, attacker: { square: 'c6', piece: 'n' }, defenders: 0 })

    // A resend answers the same without paying again; a second answer needs a new serve.
    const again = await answer(card, ['e7'], attemptId)
    expect(again.body).toMatchObject({ result: 'solved', xpEarned: PUZZLE_SOLVED_XP })
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { xp: true } })
    expect(user.xp).toBe(PUZZLE_SOLVED_XP)
    expect((await answer(card, ['e7'])).status).toBe(400)
  })

  it('fails a wrong answer, tells what was missed and brings the card back', async () => {
    await addPuzzle(P00BJM)
    const card = (await http().get('/api/safety/next').set('Authorization', auth())).body.card.id as string
    await servedAgo(card)
    const res = await answer(card, ['a6'])
    expect(res.body).toMatchObject({ result: 'failed', missed: ['e7'], extra: ['a6'], xpEarned: 0 })
    const stored = await ctx.prisma.safetyCard.findUniqueOrThrow({ where: { id: card } })
    expect(stored.repetitions).toBe(0)
  })

  it('takes turns among the questions and does not repeat a position of the same kind', async () => {
    await addPuzzle(P00BJM, 10)
    await addPuzzle(P0071K, 20)
    const kinds: string[] = []
    for (let i = 0; i < 3; i++) {
      const card = (await http().get('/api/safety/next').set('Authorization', auth())).body.card
      kinds.push(card.kind)
      await servedAgo(card.id)
      await answer(card.id, [])
    }
    expect(kinds).toEqual(['win', 'protect', 'threat'])
    const cards = await ctx.prisma.safetyCard.findMany({ select: { kind: true, puzzle: { select: { lichessId: true } } } })
    expect(cards.map((c) => `${c.kind}:${c.puzzle.lichessId}`).sort()).toEqual(['protect:0071K', 'threat:00BJm', 'win:00BJm'])
  })

  it('shares the puzzles daily XP cap', async () => {
    const puzzle = await addPuzzle(P00BJM)
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    await ctx.prisma.puzzleAttempt.create({
      data: { userId: user.id, attemptId: randomUUID(), puzzleId: puzzle.id, result: 'solved', rated: true, ratingBefore: 800, ratingAfter: 810, xpEarned: PUZZLE_DAILY_XP_CAP - 1, source: 'adaptive' },
    })
    const card = (await http().get('/api/safety/next').set('Authorization', auth())).body.card.id as string
    await servedAgo(card)
    const res = await answer(card, ['e7'])
    expect(res.body).toMatchObject({ result: 'solved', xpEarned: 1, dailyCapReached: true })
  })

  it('reads at most a budget of puzzles per request when none makes a question', async () => {
    const quiet = { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: 'e2e4 e7e5', themes: ['hangingPiece'], rating: 1000 }
    await ctx.prisma.puzzle.createMany({
      data: Array.from({ length: 150 }, (_, i) => ({ ...quiet, lichessId: `quiet${i}`, band: puzzleBand(1000), openingTags: [], seed: i * 1000, popularity: 95, nbPlays: 1000 })),
    })
    const builds = jest.spyOn(ChessBoardSafety.prototype, 'sideToMove')
    const res = await http().get('/api/safety/next').set('Authorization', auth())
    expect(res.body).toEqual({ card: null, dueLeft: 0 })
    expect(builds.mock.calls.length).toBeLessThanOrEqual(SAFETY_BUILD_BUDGET)
    builds.mockRestore()
  })

  it('puts off a due card that no longer makes a question and does not count it', async () => {
    const puzzle = await addPuzzle(P00BJM)
    const user = await ctx.prisma.user.findFirstOrThrow({ select: { id: true } })
    await ctx.prisma.safetyCard.create({ data: { userId: user.id, puzzleId: puzzle.id, kind: 'protect', nextReview: new Date(Date.now() - 60_000) } })
    expect((await http().get('/api/safety/overview').set('Authorization', auth())).body.due).toBe(1)
    const next = await http().get('/api/safety/next').set('Authorization', auth())
    expect(next.body.card.kind).not.toBe('protect')
    expect(next.body.dueLeft).toBe(0)
    const broken = await ctx.prisma.safetyCard.findFirstOrThrow({ where: { kind: 'protect' } })
    expect(broken.nextReview.getTime()).toBeGreaterThan(Date.now())
  })

  it('refuses a malformed answer', async () => {
    const res = await http().post('/api/safety/x/attempts').set('Authorization', auth()).send({ squares: ['z9'], attemptId: randomUUID() })
    expect(res.status).toBe(400)
  })
})
