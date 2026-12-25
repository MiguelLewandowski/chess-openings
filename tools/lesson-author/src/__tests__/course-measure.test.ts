import { popularMistakes, type MoveAlternatives } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { readCourse } from '../course'
import { measureCourse, type MeasureDeps } from '../course-measure'
import type { Explorer } from '../measure'
import type { Engine } from '../sources/engine'
import type { Tablebase } from '../sources/tablebase'

const NO_TABLEBASE: Tablebase = { name: 'vazia', probe: async () => null }

// Rates every legal move: `cps` says how good some are (White's side); the others are even.
function engineOf(cps: Record<string, number>): Engine {
  return {
    name: 'fixo',
    analyse: async (fen) => ({
      source: 'fixo',
      depth: 1,
      lines: new Chess(fen).moves({ verbose: true }).map((m) => {
        const [reply] = new Chess(m.after).moves()
        const mate = m.san.endsWith('#') ? (m.color === 'w' ? 1 : -1) : null
        return { san: reply ? [m.san, reply] : [m.san], cp: mate ? null : (cps[m.san] ?? 0), mate }
      }),
    }),
    close: async () => {},
  }
}

const lesson = (title: string, fen: string, moves: string) => `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n[SetUp "1"]\n[FEN "${fen}"]\n\n${moves} *\n`

async function measure(pgn: string, cps: Record<string, number>, over: Partial<MeasureDeps> = {}) {
  const engine = engineOf(cps)
  return measureCourse(readCourse(pgn), { tablebase: NO_TABLEBASE, engine, deepEngine: { ...engine, analyse: async () => null }, explorer: null, portuguese: true, reasons: [], ...over })
}

const sans = (list: { san: string }[] = []) => list.map((m) => m.san).sort()
const onlyAnswer = (positions: { answers?: Record<string, MoveAlternatives> }[], san: string) => positions.find((p) => p.answers?.[san])!.answers![san]

// White to move, more than 7 pieces: two rooks can mate on the back rank.
const BACK_RANK = '6k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1'
const COLUMN = '6k1/5ppp/8/8/8/8/R4PPP/6K1 w - - 0 1'
const TAKE = '6k1/5ppp/8/3p4/8/2N5/5PPP/3R2K1 w - - 0 1'

describe('a position set up by hand', () => {
  it('should take any mate where the exercise asks for mate, and nothing less', async () => {
    const { positions } = await measure(lesson('Mate', BACK_RANK, '{Dê mate em um lance.} 1. Ra8#'), { Ra7: 900, Re7: 900 })
    const answer = onlyAnswer(positions, 'Ra8#')
    expect(sans(answer.also)).toEqual(['Re8#'])
    expect(popularMistakes(answer).find((m) => m.san === 'Ra7')?.why).toBe('Ainda ganha, mas havia mate agora.')
  })

  it('should take every capture that does what was asked, and say what a quiet move missed', async () => {
    const { positions } = await measure(lesson('Captura', TAKE, '{Capture o peão de d5.} 1. Nxd5'), { Nxd5: 300, Rxd5: 240, h3: 290 })
    const answer = onlyAnswer(positions, 'Nxd5')
    expect(sans(answer.also)).toEqual(['Rxd5'])
    expect(answer.slip?.find((m) => m.san === 'h3')).toMatchObject({ loss: 0, why: 'É um bom lance, mas aqui o exercício pede a captura.' })
  })

  it('should take any square of the file when any will do, even a bad one', async () => {
    const pgn = lesson('Coluna', COLUMN, '{Leve a torre a qualquer casa da coluna a.} 1. Ra5')
    const answer = onlyAnswer((await measure(pgn, { Ra7: -400 })).positions, 'Ra5')
    expect(sans(answer.also)).toEqual(['Ra1', 'Ra3', 'Ra4', 'Ra6', 'Ra7', 'Ra8#'])
    expect(answer.slip?.map((m) => m.why)).toContain('É um bom lance, mas aqui o exercício pede um lance com a torre na coluna a.')
  })

  it('should never invent a frequency', async () => {
    const { positions } = await measure(lesson('Livre', TAKE, '1. Nxd5'), { Nxd5: 300 })
    const answer = onlyAnswer(positions, 'Nxd5')
    expect([...answer.also, ...popularMistakes(answer)].every((m) => m.share === 0)).toBe(true)
    expect(positions[0].moves).toEqual([])
    expect(popularMistakes(answer).length).toBeLessThanOrEqual(6)
  })
})

// How often people play each move of the position, as the explorer would tell.
const played = (shares: Record<string, number>): Explorer => ({
  query: async (fen) => (fen === TAKE ? { total: 1000, opening: null, moves: Object.entries(shares).map(([san, share]) => ({ san, share, games: share * 1000, scoreForMover: 0.5 })) } : null),
})

// The second look: the position after each move, worth `cps` to White. Keeps which moves it saw.
function deepEngineOf(cps: Record<string, number>) {
  const seen: string[] = []
  const engine: Engine = {
    name: 'fundo',
    analyse: async (fen) => {
      const { san } = new Chess(TAKE).moves({ verbose: true }).find((m) => m.after === fen)!
      seen.push(san)
      return { source: 'fundo', depth: 20, lines: [{ san: new Chess(fen).moves().slice(0, 1), cp: cps[san], mate: null }] }
    },
    close: async () => {},
  }
  return { engine, seen }
}

describe('a position people play', () => {
  const quick = { Nxd5: 300, Rxd5: 267, h3: 100, Kf1: 255 }
  const shares = { Nxd5: 0.4, Rxd5: 0.3, h3: 0.2, Kf1: 0.1 }
  const look = async (deep: Record<string, number>, over = shares) => {
    const { engine, seen } = deepEngineOf(deep)
    const { positions } = await measure(lesson('Livre', TAKE, '1. Nxd5'), quick, { explorer: played(over), deepEngine: engine })
    return { answer: onlyAnswer(positions, 'Nxd5'), seen }
  }

  it('should take a popular move the quick measure called a mistake by a hair', async () => {
    const { answer } = await look({ Nxd5: 310, Rxd5: 302, Kf1: 250 })
    expect(answer.also).toEqual([{ san: 'Rxd5', share: 0.3 }])
    expect(answer.slip?.map((m) => [m.san, m.loss])).toEqual([['Kf1', 0.6]])
  })

  it('should not look again at a move that is clearly worse, nor change what it lost', async () => {
    const { answer, seen } = await look({ Nxd5: 310, Rxd5: 302, Kf1: 250 })
    expect(sans(seen.map((san) => ({ san })))).toEqual(['Kf1', 'Nxd5', 'Rxd5'])
    expect(answer.miss.map((m) => [m.san, m.loss])).toEqual([['h3', 2]])
  })

  it('should look further where the move would be the only answer', async () => {
    const rare = { Nxd5: 0.7, h3: 0.2, Kf1: 0.1 }
    const cps = { ...quick, Kf1: 230 }
    const { engine, seen } = deepEngineOf({ Nxd5: 300, Kf1: 290 })
    const { positions } = await measure(lesson('Livre', TAKE, '1. Nxd5'), cps, { explorer: played(rare), deepEngine: engine })
    expect(seen).toContain('Kf1')
    expect(sans(onlyAnswer(positions, 'Nxd5').also)).toContain('Kf1')
  })
})

describe('the report', () => {
  it('should put a written reason in place of the automatic one, and warn about one with no place', async () => {
    const reasons = [
      { fen: TAKE, san: 'Rxd5', why: 'Leva o peão, mas com a peça errada.' },
      { fen: TAKE, san: 'Nh8', why: 'Não existe.' },
    ]
    const { positions, unusedReasons } = await measure(lesson('Captura', TAKE, '1. Nxd5'), { Nxd5: 300, Rxd5: 0 }, { reasons })
    expect(popularMistakes(onlyAnswer(positions, 'Nxd5')).find((m) => m.san === 'Rxd5')?.why).toBe('Leva o peão, mas com a peça errada.')
    expect(unusedReasons.map((r) => r.san)).toEqual(['Nh8'])
  })

  it('should turn a move that serves into a slip when somebody wrote why the exercise refuses it', async () => {
    const reasons = [{ fen: TAKE, san: 'h3', why: 'Aqui o assunto é a captura.' }]
    const { positions } = await measure(lesson('Captura', TAKE, '1. Nxd5'), { Nxd5: 300, h3: 300 }, { reasons })
    const answer = onlyAnswer(positions, 'Nxd5')
    expect(sans(answer.also)).toEqual([])
    expect(answer.slip).toMatchObject([{ san: 'h3', why: 'Aqui o assunto é a captura.' }])
  })

  it('should point out two lessons that ask for different moves, only when one calls the other a mistake', async () => {
    const pgn = `${lesson('Um', TAKE, '1. Nxd5')}\n${lesson('Dois', TAKE, '1. Rxd5')}`
    expect((await measure(pgn, { Nxd5: 300, Rxd5: 300 })).conflicts).toEqual([])
    expect((await measure(pgn, { Nxd5: 300, Rxd5: 0 })).conflicts.length).toBeGreaterThan(0)
  })
})
