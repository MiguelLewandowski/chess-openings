import { describe, expect, it } from 'vitest'
import { ChessWrapper } from '../../chess'
import { handOf, letGo, touch, type Grip, type Moves } from '../hand'
import { readPosition } from '../scene'

const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
const position = readPosition(FEN)
const moves = ChessWrapper.getLegalMovesMap(FEN) as Moves
const NONE: Moves = new Map()
const grip = (extra: Partial<Grip> = {}): Grip => ({ from: 'f3', again: false, carried: false, ...extra })

describe('touching the board', () => {
  it('moves the pieces of the side the moves belong to', () => {
    expect(handOf(moves, position)).toBe('w')
    expect(handOf(NONE, position)).toBeNull()
  })

  it('picks a piece, even one with nowhere to go, and never one of the opponent', () => {
    expect(touch('f3', null, moves, position)).toBe('pick')
    expect(touch('a1', null, moves, position)).toBe('pick')
    expect(touch('c6', null, moves, position)).toBe('none')
    expect(touch('e4', null, NONE, position)).toBe('none')
  })

  it('with a piece picked, plays on its squares, changes piece on another and lets go elsewhere', () => {
    expect(touch('e5', 'f3', moves, position)).toBe('play')
    expect(touch('d2', 'f3', moves, position)).toBe('pick')
    expect(touch('a5', 'f3', moves, position)).toBe('none')
  })
})

describe('letting go', () => {
  it('after a tap keeps the piece picked, and a second tap lets it go', () => {
    expect(letGo(grip(), 'f3', moves)).toEqual({ kind: 'keep' })
    expect(letGo(grip({ again: true }), 'f3', moves)).toEqual({ kind: 'drop' })
  })

  it('after a drag plays only where the piece may go', () => {
    expect(letGo(grip({ carried: true }), 'g5', moves)).toEqual({ kind: 'play', to: 'g5' })
    expect(letGo(grip({ carried: true }), 'f6', moves)).toEqual({ kind: 'drop' })
    expect(letGo(grip({ carried: true }), null, moves)).toEqual({ kind: 'drop' })
  })

  it('back on its own square stays picked', () => {
    expect(letGo(grip({ carried: true, again: true }), 'f3', moves)).toEqual({ kind: 'keep' })
  })
})
