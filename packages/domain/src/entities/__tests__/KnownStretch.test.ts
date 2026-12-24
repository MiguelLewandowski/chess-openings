import { describe, it, expect } from 'vitest'
import { knownStretch } from '../KnownStretch'

const line = (moves: string, initialFen: string | null = null) => ({ initialFen, sans: moves.split(' ') })
const LINE = line('e4 e5 Bc4 Nf6 d3 Nc6 Nf3 Bc5')
const LONG = line('e4 e5 Bc4 Nf6 d3 Nc6 Nf3 Bc5 O-O d6 c3')

describe('knownStretch', () => {
  it('should be the longest start shared with a practised line', () => {
    const practiced = [line('e4 e5 Bc4 Bc5 Nf3'), line('e4 e5 Bc4 Nf6 d3 Bc5'), line('d4 d5')]
    expect(knownStretch({ line: LONG, opponentStarts: false, firstOfCourse: false, practiced })).toBe(5)
  })

  it('should be nothing in the first lesson of the course, or before any other is practised', () => {
    expect(knownStretch({ line: LINE, opponentStarts: false, firstOfCourse: true, practiced: [LINE] })).toBe(0)
    expect(knownStretch({ line: LINE, opponentStarts: false, firstOfCourse: false, practiced: [] })).toBe(0)
  })

  it('should stop where the student still has three moves to play', () => {
    const practiced = [line([...LINE.sans, 'c3'].join(' '))]
    // White has e4, Bc4, d3 and Nf3; Black has e5, Nf6, Nc6 and Bc5.
    expect(knownStretch({ line: LINE, opponentStarts: false, firstOfCourse: false, practiced })).toBe(2)
    expect(knownStretch({ line: LINE, opponentStarts: true, firstOfCourse: false, practiced })).toBe(3)
  })

  it('should be nothing in a line of three moves of the student or fewer', () => {
    const short = line('e4 e5 Bc4')
    expect(knownStretch({ line: short, opponentStarts: false, firstOfCourse: false, practiced: [LINE] })).toBe(0)
  })

  it('should not compare lines that start from different positions', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2'
    expect(knownStretch({ line: LINE, opponentStarts: false, firstOfCourse: false, practiced: [line('e4 e5 Bc4', fen)] })).toBe(0)
    // No position written is the initial one.
    const initial = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(knownStretch({ line: LINE, opponentStarts: false, firstOfCourse: false, practiced: [line('e4 e5', initial)] })).toBe(2)
  })
})
