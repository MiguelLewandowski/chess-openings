import { describe, it, expect } from 'vitest'
import { knownStretch } from '../KnownStretch'

const line = (moves: string, initialFen: string | null = null) => ({ initialFen, sans: moves.split(' ') })
const LINE = line('e4 e5 Bc4 Nf6 d3 Nc6 Nf3 Bc5')

describe('knownStretch', () => {
  it('should be the longest start shared with a practised line', () => {
    const practiced = [line('e4 e5 Bc4 Bc5 Nf3'), line('e4 e5 Bc4 Nf6 d3 Bc5'), line('d4 d5')]
    expect(knownStretch({ line: LINE, firstOfCourse: false, practiced })).toBe(5)
  })

  it('should be nothing in the first lesson of the course, or before any other is practised', () => {
    expect(knownStretch({ line: LINE, firstOfCourse: true, practiced: [LINE] })).toBe(0)
    expect(knownStretch({ line: LINE, firstOfCourse: false, practiced: [] })).toBe(0)
  })

  it('should cover the whole line when it is the start of a longer one', () => {
    expect(knownStretch({ line: LINE, firstOfCourse: false, practiced: [line([...LINE.sans, 'c3'].join(' '))] })).toBe(LINE.sans.length)
  })

  it('should not compare lines that start from different positions', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2'
    expect(knownStretch({ line: LINE, firstOfCourse: false, practiced: [line('e4 e5 Bc4', fen)] })).toBe(0)
    // No position written is the initial one.
    const initial = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(knownStretch({ line: LINE, firstOfCourse: false, practiced: [line('e4 e5', initial)] })).toBe(2)
  })
})
