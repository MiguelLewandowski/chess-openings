import { existsSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import '../setup'
import { StockfishEngine, type Engine, type EngineLine } from '../sources/engine'
import { boardProblems, engineProblems, judgeStep, type StudentStep } from '../tutorial/check'
import { FUNDAMENTOS } from '../tutorial/fundamentos'
import type { Tutorial, TutorialLesson } from '../tutorial/pgn'
import { PRIMEIROS_PASSOS } from '../tutorial/primeiros-passos'

const tutorialOf = (lesson: TutorialLesson): Tutorial => ({ studyName: 'Teste', lessons: [lesson] })

// The fork lesson as written, and copies broken on purpose: each one must be caught.
const fork = FUNDAMENTOS.lessons.find((l) => l.title === 'O garfo do cavalo')!
const withFirstStep = (step: Partial<TutorialLesson['practice']['steps'][number]>): TutorialLesson => ({
  ...fork,
  practice: { ...fork.practice, steps: [{ ...fork.practice.steps[0], ...step }, ...fork.practice.steps.slice(1)] },
})

describe('the tutorials on the board', () => {
  it('should have no illegal move, wrong side or false claim in either tutorial', () => {
    expect(boardProblems(PRIMEIROS_PASSOS)).toEqual([])
    expect(boardProblems(FUNDAMENTOS)).toEqual([])
  })

  it('should give the fundamentals 15 to 20 lessons, each with a demonstration and a practice', () => {
    expect(FUNDAMENTOS.lessons.length).toBeGreaterThanOrEqual(15)
    expect(FUNDAMENTOS.lessons.length).toBeLessThanOrEqual(20)
    for (const lesson of FUNDAMENTOS.lessons) {
      expect(lesson.demo.moves.length, lesson.title).toBeGreaterThan(0)
      expect(lesson.practice.steps.length, lesson.title).toBeGreaterThan(0)
    }
  })

  it('should prove every mate the fundamentals teach as a mate', () => {
    // A lesson about mates whose practice ends without a checked mate would teach on faith.
    for (const title of ['O mate do corredor', 'A escada: mate com duas torres', 'Dama e rei: o mate sem afogar', 'O mate do louco', 'A armadilha de Légal']) {
      const lesson = FUNDAMENTOS.lessons.find((l) => l.title === title)!
      expect(lesson.practice.steps.at(-1)?.proof?.mate, title).toBe(true)
    }
  })

  // Golden fixtures: a checker earns trust by failing the broken cases.
  it('should catch a fork that does not attack the second piece', () => {
    const lesson = withFirstStep({ proof: { check: true, attacks: ['e7>g8', 'e7>a8'] } })
    expect(boardProblems(tutorialOf(lesson)).map((p) => p.message)).toEqual([expect.stringMatching(/e7>a8.*não há peça adversária em a8/)])
  })

  it('should catch a mate that is not a mate and a pin that does not line up', () => {
    const lesson = withFirstStep({ proof: { mate: true, through: ['e7>d5>a2'] } })
    const messages = boardProblems(tutorialOf(lesson)).map((p) => p.message)
    expect(messages).toContainEqual(expect.stringMatching(/deveria dar xeque-mate/))
    expect(messages).toContainEqual(expect.stringMatching(/e7>d5>a2/))
  })

  it('should catch a promise of material the line does not keep (golden fixture: the old pin lesson)', () => {
    // The first version: after 1.d5 a6 2.dxc6 axb5 the material is level, yet the text said "Peça ganha!".
    const pin = FUNDAMENTOS.lessons.find((l) => l.title === 'A cravada')!
    const [first] = pin.practice.steps
    const old: TutorialLesson = {
      ...pin,
      practice: {
        ...pin.practice,
        steps: [
          { ...first, reply: { san: 'a6', comment: 'As pretas atacam o seu bispo. Não importa: capture o cavalo primeiro.' } },
          { accept: ['dxc6', 'Bxc6+'], comment: 'Peça ganha! A cravada transforma uma peça em alvo fixo.' },
        ],
      },
    }
    expect(boardProblems(tutorialOf(old)).map((p) => p.message)).toEqual([expect.stringMatching(/promete ganho de material.*saldo \+0/)])
    expect(boardProblems(tutorialOf(pin))).toEqual([])
  })

  it('should catch a student move played by the wrong side and an illegal move', () => {
    expect(boardProblems(tutorialOf({ ...fork, orientation: 'black' })).map((p) => p.message)).toContainEqual(expect.stringMatching(/é a vez das brancas/))
    expect(boardProblems(tutorialOf(withFirstStep({ accept: ['Nb5'] })))[0].message).toMatch(/lance ilegal/)
  })
})

// An engine that answers from a table: `before` scores the moves of the position, `after` the
// position each accepted move leaves (White's point of view, in centipawns).
function tableEngine(before: Record<string, number>, after: Record<string, number>, fen: string): Engine {
  return {
    name: 'tabela',
    async analyse(position) {
      if (position === fen) {
        const lines: EngineLine[] = Object.entries(before)
          .sort(([, a], [, b]) => b - a)
          .map(([san, cp]) => ({ san: [san], cp, mate: null }))
        return { source: 'tabela', depth: 1, lines }
      }
      const san = Object.keys(after).find((move) => afterFen(fen, move) === position)
      return san ? { source: 'tabela', depth: 1, lines: [{ san: ['Kh1'], cp: after[san], mate: null }] } : null
    },
    async close() {},
  }
}

const afterFen = (fen: string, san: string) => {
  const chess = new Chess(fen)
  chess.move(san)
  return chess.fen()
}

describe('judgeStep', () => {
  const fen = fork.practice.fen
  const step = (accept: string[], engine: StudentStep['engine']): StudentStep => ({ where: 'garfo', fenBefore: fen, accept, engine, student: 'w' })

  it('should pass the fork when the engine agrees it is the move', async () => {
    const engine = tableEngine({ 'Ne7+': 900, Kf1: 0, Nd4: -10 }, { 'Ne7+': 890 }, fen)
    expect((await judgeStep(step(['Ne7+'], 'best'), engine)).problem).toBeNull()
  })

  it('should fail an accepted move that throws the advantage away', async () => {
    const engine = tableEngine({ 'Ne7+': 900, Nd4: -10 }, { Nd4: -10 }, fen)
    expect((await judgeStep(step(['Nd4'], 'sound'), engine)).problem).toMatch(/entrega a vantagem/)
  })

  it('should fail a "best" step when a move left out is just as good', async () => {
    const engine = tableEngine({ 'Ne7+': 900, Nd8: 880, Kf1: 0 }, { 'Ne7+': 900 }, fen)
    expect((await judgeStep(step(['Ne7+'], 'best'), engine)).problem).toMatch(/Nd8.*quase tão bom/)
  })
})

// The engine layer needs a real Stockfish (STOCKFISH_PATH, read from the repo's .env); CI has
// none and skips it. Run it locally before importing the course: `pnpm tutorial:check` too.
const stockfish = process.env.STOCKFISH_PATH
describe.skipIf(!stockfish || !existsSync(stockfish))('the fundamentals with Stockfish', () => {
  it('should accept no move the engine refutes, and leave no equal move out of a "best" step', async () => {
    const engine = new StockfishEngine(stockfish!, 16)
    try {
      expect(await engineProblems(FUNDAMENTOS, engine)).toEqual([])
    } finally {
      await engine.close()
    }
  }, 900_000)

  it('should fail the fork lesson when it praises a quiet knight move instead of the fork', async () => {
    const engine = new StockfishEngine(stockfish!, 16)
    try {
      const broken: TutorialLesson = { ...fork, practice: { ...fork.practice, steps: [{ accept: ['Nd4'], comment: 'Isso!' }] } }
      const problems = await engineProblems(tutorialOf(broken), engine)
      expect(problems.map((p) => p.message)).toEqual([expect.stringMatching(/Nd4.*entrega a vantagem/)])
    } finally {
      await engine.close()
    }
  }, 120_000)
})
