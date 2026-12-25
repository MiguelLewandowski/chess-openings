import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { doStep, keyOf, legalSteps, nameOf, readBoard, rivalSteps, undoStep } from '@chess-openings/domain/play/board'
import { rivalReply } from '../challenge-game'

const POSITIONS = [
  'r1bqk2r/pppp1ppp/2n2n2/4p3/1b2P3/2NP1N2/PPP2PPP/R1BQKB1R w - - 0 1',
  '3r2k1/1P3ppp/8/2b5/4n3/2N5/PP3PPP/4RK2 w - - 0 1',
  '8/2p3P1/8/1r3k1K/8/6Q1/1p6/8 w - - 0 1',
  '4k3/pppp4/8/8/8/8/4PPPP/4K3 w - - 0 1',
]
const mirrored = (fen: string) => {
  const [rows] = fen.split(' ')
  const swapped = rows.split('/').reverse().join('/').replace(/[a-z]/gi, (char) => (char === char.toUpperCase() ? char.toLowerCase() : char.toUpperCase()))
  return `${swapped} b - - 0 1`
}
const moved = (fen: string) => [...new Set(new Chess(fen).moves({ verbose: true }).map(({ from, to }) => from + to))].sort()

describe('the board that looks ahead', () => {
  it.each([...POSITIONS, ...POSITIONS.map(mirrored)])('knows the same moves as the rules, on both sides: %s', (fen) => {
    const student = fen.split(' ')[1] as 'w' | 'b'
    const board = readBoard(fen, student)
    const before = keyOf(board)
    const named = (steps: ReturnType<typeof legalSteps>) => steps.map(({ from, to }) => nameOf(board, from) + nameOf(board, to)).sort()
    const steps = legalSteps(board, 1)
    expect(named(steps)).toEqual(moved(fen))
    for (const step of steps) {
      const move = new Chess(fen).move({ from: nameOf(board, step.from), to: nameOf(board, step.to), promotion: 'q' })
      doStep(board, step)
      expect(keyOf(board)).toBe(keyOf(readBoard(move.after, student)))
      // An en passant is the one move left out.
      const replies = new Chess(move.after).moves({ verbose: true }).filter((reply) => !reply.isEnPassant())
      const options = legalSteps(board, -1)
      expect(named(options)).toEqual([...new Set(replies.map(({ from, to }) => from + to))].sort())
      undoStep(board, step)
    }
    expect(keyOf(board)).toBe(before)
  })

  it('expects from the rival what the rival does', () => {
    for (const fen of [...POSITIONS.slice(1), ...POSITIONS.slice(1).map(mirrored)]) {
      const student = fen.split(' ')[1] as 'w' | 'b'
      for (const move of new Chess(fen).moves({ verbose: true })) {
        if (new Chess(move.after).isGameOver()) continue
        for (const rival of ['still', 'defends'] as const) {
          const board = readBoard(move.after, student)
          const expected = rivalSteps(board, rival, legalSteps(board, -1)).map((step) => step && nameOf(board, step.from) + nameOf(board, step.to))
          const answers = [0, 0.4, 0.99].map((luck) => rivalReply(move.after, rival, () => luck).move)
          for (const answer of answers) expect(expected).toContain(answer && answer.from + answer.to)
        }
      }
    }
  }, 30_000)
})
