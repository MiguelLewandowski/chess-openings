import { positionKey } from '@chess-openings/domain'
import { describe, expect, it } from 'vitest'
import { bookOf, contradictions, openingMoves, readCourse } from '../course'
import { coverageOf, openHoles, readWaivers, type GameStats } from '../coverage'
import { playLine } from '../pgn/lines'
import type { ExplorerMove, ExplorerResult } from '../sources/explorer'

const chapter = (title: string, moves: string, fen?: string) =>
  `[Event "${title}"]\n[StudyName "Curso"]\n[ChapterName "${title}"]\n[Orientation "white"]\n${fen ? `[SetUp "1"]\n[FEN "${fen}"]\n` : ''}\n${moves} *\n`
const fenAfter = (line: string) => playLine(line).fen

const COURSE = [
  chapter('Um', '1. e4 e5 2. Bc4 Nf6 3. d3 (3. Nc3 Bc5) 3... Bc5 4. Nf3'),
  chapter('Um | Crítica: após 2...Cc6', '{Qual?} 3. Nf3', fenAfter('1.e4 e5 2.Bc4 Cc6')),
  chapter('Dois', '1. e4 e5 2. Bc4 Bc5 3. Nf3'),
].join('\n')

const moves = (shares: Record<string, number>): ExplorerResult => ({
  total: 1000,
  moves: Object.entries(shares).map(([san, share]): ExplorerMove => ({ san, share, games: 1000 * share, scoreForMover: 0.5 })),
  opening: null,
})
const games = (positions: Record<string, Record<string, number>>): GameStats => {
  const byKey = new Map(Object.entries(positions).map(([line, shares]) => [positionKey(fenAfter(line)), moves(shares)]))
  return async (fen) => byKey.get(positionKey(fen)) ?? null
}

describe('readCourse', () => {
  const course = readCourse(COURSE)

  it('should tell what the app asks for from what it only shows', () => {
    expect(course.lessons.map((l) => [l.title, l.cards.length])).toEqual([['Um', 1], ['Dois', 0]])
    const afterNc6 = positionKey(fenAfter('1.e4 e5 2.Bc4 Cc6'))
    expect(bookOf(course, 'trained').get(afterNc6)).toBe('Nf3')
    expect(bookOf(course, 'trained', 0).size).toBe(0)
    // 3.d3 is the answer; 3.Nc3 is a variation.
    expect(bookOf(course, 'trained').get(positionKey(fenAfter('1.e4 e5 2.Bc4 Cf6')))).toBe('d3')
  })

  it('should start the opening at the last shared move of the student', () => {
    expect(openingMoves(course)!.map((n) => n.san)).toEqual(['e4', 'e5', 'Bc4'])
    expect(openingMoves(readCourse(chapter('Final', '1. Kd4', '8/8/8/3k4/8/3K4/3P4/8 w - - 0 1')))).toBeNull()
  })

  it('should find a position taught with two answers, unless the other is declared as good', () => {
    // 3.Nc3 is a variation next to 3.d3, in the same lesson.
    expect(contradictions(course)).toEqual([])

    const other = chapter('Três', '1. e4 e5 2. Bc4 Nf6 3. Nf3')
    const [clash] = contradictions(readCourse(`${COURSE}\n${other}`))
    expect([clash.asked.where, clash.taught.where]).toEqual(['lição 1', 'lição 3'])
    const declared = COURSE.replace('3. d3 (', '3. d3 {[%also Nf3:0.3]} (')
    const both = other.replace('3. Nf3', '3. Nf3 {[%also d3:0.4]}')
    // What is left is only shown: the variation 3.Nc3 against 3.Nf3.
    expect(contradictions(readCourse(`${declared}\n${both}`)).filter((c) => c.taught.graded)).toEqual([])
  })
})

describe('coverageOf', () => {
  const course = readCourse(COURSE)
  const stats = games({
    '1.e4 e5 2.Bc4': { Nf6: 0.5, Bc5: 0.3, d6: 0.2 },
    '1.e4 e5 2.Bc4 Cf6 3.d3': { Bc5: 0.4, Nc6: 0.6 },
  })
  const measure = () => coverageOf(bookOf(course, 'written'), fenAfter('1.e4 e5 2.Bc4'), 'w', stats)

  it('should follow the games while the book has an answer', async () => {
    const { atMove, movesPerGame, reach } = await measure()
    expect(atMove.get(3)).toBeCloseTo(0.8)
    expect(atMove.get(4)).toBeCloseTo(0.2)
    expect(movesPerGame).toBeCloseTo(1)
    expect(reach.get(positionKey(fenAfter('1.e4 e5 2.Bc4 Bc5')))).toBeCloseTo(0.3)
  })

  it('should list the replies without an answer, but not where a line ends on purpose', async () => {
    const { holes } = await measure()
    expect(holes.map((h) => [h.line.join(' '), Number(h.reach.toFixed(2))])).toEqual([
      ['Nf6 d3 Nc6', 0.3],
      ['d6', 0.2],
    ])
    const waived = readWaivers('// comentário\n1.e4 e5 2.Bc4 d6: segue o mesmo plano\n')
    expect(openHoles(holes, waived).map((h) => h.line.join(' '))).toEqual(['Nf6 d3 Nc6'])
  })

  it('should add up two move orders that meet', async () => {
    const meeting = readCourse([
      chapter('Um', '1. d4 Nf6 2. Nf3 e6 3. e3'),
      chapter('Dois', '1. d4 e6 2. Nf3 Nf6 3. e3'),
    ].join('\n'))
    const { atMove, reach } = await coverageOf(bookOf(meeting, 'trained'), fenAfter('1.d4'), 'w', games({
      '1.d4': { Nf6: 0.5, e6: 0.5 },
      '1.d4 Cf6 2.Cf3': { e6: 0.4, d5: 0.6 },
      '1.d4 e6 2.Cf3': { Nf6: 0.2, d5: 0.8 },
    }))
    expect(atMove.get(3)).toBeCloseTo(0.3)
    expect(reach.get(positionKey(fenAfter('1.d4 e6 2.Cf3 Cf6')))).toBeCloseTo(0.3)
  })

  it('should refuse a waiver without a reason', () => {
    expect(() => readWaivers('1.d4 g6')).toThrow(/sem motivo/)
    expect(() => readWaivers('1.d4 g6:')).toThrow(/sem motivo/)
  })
})
