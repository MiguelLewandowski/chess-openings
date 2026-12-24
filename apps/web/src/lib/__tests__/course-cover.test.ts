import { describe, expect, it } from 'vitest'
import { courseCover, numberMoves, pliesBeforeBranch, type CoverMove } from '../course-cover'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

// A line as the API sends it: each move points at the one before.
function line(sans: [string, string, boolean][]): CoverMove[] {
  return sans.map(([san, fen, isOpponentResponse], i) => ({
    id: `m${i}`,
    san,
    fen,
    parentId: i === 0 ? null : `m${i - 1}`,
    isOpponentResponse,
  }))
}

const FRENCH = line([
  ['e4', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', true],
  ['e6', 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', false],
  ['d4', 'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2', true],
  ['d5', 'rnbqkbnr/ppp2ppp/4p3/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3', false],
])

const BISHOP = line([
  ['e4', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', false],
  ['e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', true],
  ['Bc4', 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2', false],
  ['Cc6', 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3', true],
])

describe('pliesBeforeBranch', () => {
  it('counts the half-moves before a white or a black reply', () => {
    expect(pliesBeforeBranch('2.d4')).toBe(2)
    expect(pliesBeforeBranch('2...Cc6')).toBe(3)
    expect(pliesBeforeBranch('1.e4')).toBe(0)
  })

  it('gives up on a label without a move number', () => {
    expect(pliesBeforeBranch('Linha principal')).toBeNull()
  })
})

describe('numberMoves', () => {
  it('numbers from the starting position', () => {
    expect(numberMoves(START, ['e4', 'e6', 'd4'])).toBe('1.e4 e6 2.d4')
  })

  it('starts with an ellipsis when Black moves first', () => {
    expect(numberMoves('8/8/8/8/8/8/8/8 b - - 0 7', ['Dxg4', 'Txg4'])).toBe('7...Dxg4 8.Txg4')
  })
})

describe('courseCover', () => {
  it('shows the French right before White chooses the branch, from Black', () => {
    expect(courseCover({ initialFen: START, moves: FRENCH }, 'pt', { branch: '2.d4' })).toEqual({
      fen: FRENCH[1].fen,
      moves: '1.e4 e6',
      player: 'black',
    })
  })

  it('shows the Bishop opening after 2.Bc4 when Black is the one who branches', () => {
    expect(courseCover({ initialFen: START, moves: BISHOP }, 'pt', { branch: '2...Cc6' })).toEqual({
      fen: BISHOP[2].fen,
      moves: '1.e4 e5 2.Bc4',
      player: 'white',
    })
  })

  it('falls back to two moves each without a branch', () => {
    expect(courseCover({ initialFen: START, moves: FRENCH }, 'pt', { branch: null })?.moves).toBe('1.e4 e6 2.d4 d5')
  })

  it('goes to the end of a line somebody chose', () => {
    expect(courseCover({ initialFen: START, moves: FRENCH }, 'pt', 'end')).toMatchObject({ fen: FRENCH[3].fen, moves: '1.e4 e6 2.d4 d5' })
  })

  // "1.Rg3" on the cover of a book in Portuguese (1.Tg3).
  it('prints the moves in the letters of the course', () => {
    const rook = line([['Rg3', '4k3/8/8/8/8/6R1/8/4K3 b - - 0 1', false]])
    const start = '4k3/8/8/8/8/8/8/4K1R1 w - - 0 1'
    expect(courseCover({ initialFen: start, moves: rook }, 'pt', 'end')?.moves).toBe('1.Tg3')
    expect(courseCover({ initialFen: start, moves: rook }, 'en', 'end')?.moves).toBe('1.Rg3')
  })

  it('has no cover for a line the student never plays', () => {
    const watchOnly = FRENCH.map((move) => ({ ...move, isOpponentResponse: true }))
    expect(courseCover({ initialFen: START, moves: watchOnly }, 'pt', { branch: '2.d4' })).toBeNull()
  })
})
