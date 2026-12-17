import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { lessonsForEngine, tablebaseProblems } from '../livro/check'
import { parseBook } from '../livro/schema'
import { fromLichessAnswer, outcomeOf, type LichessTablebaseAnswer, type Tablebase } from '../sources/tablebase'
import { boardProblems } from '../tutorial/check'
import { FUNDAMENTOS } from '../tutorial/fundamentos'
import type { Tutorial, TutorialLesson } from '../tutorial/pgn'

// Real answers of tablebase.lichess.ovh for every position the tests walk through, recorded
// once (src/livro/record-fixture.ts) so the tests run offline and still judge real chess.
const recorded = JSON.parse(readFileSync(new URL('./fixtures/tablebase.json', import.meta.url), 'utf8')) as Record<string, LichessTablebaseAnswer>

const recordedTablebase: Tablebase = {
  name: 'gravada',
  async probe(fen) {
    const answer = recorded[fen]
    return answer ? fromLichessAnswer(answer) : null
  },
}

const book = parseBook(JSON.parse(readFileSync(new URL('../../livros/finais-essenciais.json', import.meta.url), 'utf8')))
const lessonOf = (tutorial: Tutorial, title: string) => tutorial.lessons.find((l) => l.title === title)!
const only = (lesson: TutorialLesson): Tutorial => ({ studyName: 'Teste', lessons: [lesson] })
const messages = async (lesson: TutorialLesson) => (await tablebaseProblems(only(lesson), recordedTablebase)).map((p) => p.message)

const square = lessonOf(FUNDAMENTOS, 'A regra do quadrado')
const withSteps = (lesson: TutorialLesson, steps: TutorialLesson['practice']['steps']): TutorialLesson => ({ ...lesson, practice: { ...lesson.practice, steps } })

describe('outcomes of the tablebase', () => {
  it('should count wins and losses past the 50-move rule as draws, and unproven results as unknown', () => {
    expect(outcomeOf('win')).toBe('win')
    expect(outcomeOf('cursed-win')).toBe('draw')
    expect(outcomeOf('blessed-loss')).toBe('draw')
    expect(outcomeOf('maybe-win')).toBeNull()
    expect(outcomeOf('unknown')).toBeNull()
  })

  it('should read each move from the side that played it', () => {
    const result = fromLichessAnswer(recorded['7k/8/5K2/p7/8/8/8/8 w - - 0 1'])
    expect(result.outcome).toBe('draw')
    expect(result.moves.find((m) => m.san === 'Ke5')?.outcome).toBe('draw')
    expect(result.moves.find((m) => m.san === 'Kf5')?.outcome).toBe('loss')
  })
})

describe('the pilot book against the tablebase', () => {
  // The recorded answers cover the three pilot lessons; the rest of the book is checked live by
  // `pnpm lessons:livro`.
  it('should pass the board checks and the tablebase in the three pilot lessons', async () => {
    const pilotTitles = ['O quadrado do peão', 'A oposição', 'A posição de Lucena']
    const pilot = { ...book, lessons: book.lessons.filter((l) => pilotTitles.includes(l.title)) }
    expect(pilot.lessons.map((l) => l.title)).toEqual(pilotTitles)
    expect(boardProblems(book)).toEqual([])
    expect(await tablebaseProblems(pilot, recordedTablebase)).toEqual([])
  })

  it('should also pass the two endgame lessons of the fundamentals, checked before only by Stockfish', async () => {
    expect(await messages(square)).toEqual([])
    expect(await messages(lessonOf(FUNDAMENTOS, 'Rei e peão: a oposição'))).toEqual([])
  })

  // Golden fixtures: a checker earns trust by failing the broken cases.
  it('should fail a practice that accepts a losing move (golden fixture: Kf5 walks out of the square)', async () => {
    // One step only: after Kf5 the rest of the line would not even be legal.
    const broken = withSteps(square, [{ ...square.practice.steps[0], accept: ['Kf5'], reply: undefined }])
    expect(await messages(broken)).toContainEqual(expect.stringMatching(/Kf5.*empate vira derrota/))
  })

  it('should fail a "best" step that leaves out a move as fast as the accepted one', async () => {
    const lucena = lessonOf(book, 'A posição de Lucena')
    // Rd5 also wins, but two plies slower than Rd4: accepting Rd5 alone marks the faster Rd4 as a mistake.
    const broken = withSteps(lucena, [{ ...lucena.practice.steps[0], accept: ['Rd5'], reply: undefined }])
    const found = await messages(broken)
    expect(found).toContainEqual(expect.stringMatching(/Rd4.*também.*seria marcado como erro/))
  })

  it('should pass a middle step that accepts every move as fast as the book one (Lucena: Rd5 and Rd3)', async () => {
    const lucena = lessonOf(book, 'A posição de Lucena')
    expect(lucena.practice.steps[0].accept).toEqual(['Rd4', 'Rd5', 'Rd3'])
    expect(await messages(lucena)).toEqual([])
  })

  it('should fail an alternative in the middle of the practice that throws the win away (golden fixture: Rd6 draws)', async () => {
    const lucena = lessonOf(book, 'A posição de Lucena')
    const [first, ...rest] = lucena.practice.steps
    const broken = withSteps(lucena, [{ ...first, accept: ['Rd4', 'Rd5', 'Rd3', 'Rd6'] }, ...rest])
    expect(await messages(broken)).toContainEqual(expect.stringMatching(/Rd6 entrega o resultado: vitória vira empate/))
  })

  it('should fail a "best" step in a drawn position when another drawing move is left out', async () => {
    const opposition = lessonOf(book, 'A oposição')
    const step = opposition.practice.steps.at(-1)!
    const fake: Tablebase = {
      name: 'falsa',
      async probe(fen) {
        const real = await recordedTablebase.probe(fen)
        if (!real) return null
        // Pretend Kf8 also draws in the last position of the practice.
        return { ...real, moves: real.moves.map((m) => (m.san === 'Kf8' ? { ...m, outcome: 'draw' as const } : m)) }
      },
    }
    const problems = await tablebaseProblems(only(opposition), fake)
    expect(problems.map((p) => p.message)).toContainEqual(expect.stringMatching(/Kf8.*também empata/))
    expect(step.accept).toEqual(['Ke8'])
  })

  it('should fail an opponent reply that throws away his own result', async () => {
    const opposition = lessonOf(book, 'A oposição')
    const firstReplyFen = (() => {
      const chess = new Chess(opposition.practice.fen)
      chess.move(opposition.practice.steps[0].accept[0])
      return chess.fen()
    })()
    const fake: Tablebase = {
      name: 'falsa',
      async probe(fen) {
        const real = await recordedTablebase.probe(fen)
        if (!real || fen !== firstReplyFen) return real
        // Pretend White's Kd6 loses the position (it cannot, but the checker must notice if it did).
        return { ...real, moves: real.moves.map((m) => (m.san === 'Kd6' ? { ...m, outcome: 'loss' as const } : m)) }
      },
    }
    expect((await tablebaseProblems(only(opposition), fake)).map((p) => p.message)).toContainEqual(
      expect.stringMatching(/resposta Kd6.*empate vira derrota/),
    )
  })

  it('should fail a lesson whose position the tablebase cannot answer, instead of passing it on faith', async () => {
    const silent: Tablebase = { name: 'muda', probe: async () => null }
    expect((await tablebaseProblems(only(square), silent))[0].message).toMatch(/sem resposta da tablebase/)
  })

  it('should send to the engine the lessons with more than 7 pieces, and keep the rest on the tablebase', () => {
    const big = { ...square, title: 'Muitas peças', demo: { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', moves: [{ san: 'Bc4' }] } }
    expect(lessonsForEngine(only(big)).map((l) => l.title)).toEqual(['Muitas peças'])
    expect(lessonsForEngine(book)).toEqual([])
  })
})

describe('the book file', () => {
  it('should reject a book with a step without an accepted move', () => {
    const raw = JSON.parse(readFileSync(new URL('../../livros/finais-essenciais.json', import.meta.url), 'utf8'))
    raw.lessons[0].practice.steps[0].accept = []
    expect(() => parseBook(raw)).toThrow(/accept/)
  })
})
