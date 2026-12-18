import { describe, expect, it } from 'vitest'
import { isCoordinateHit } from '@chess-openings/domain'
import { INTRO_SCREENS, edgeLabels, isLit } from '../coordinates'

describe('edgeLabels', () => {
  it('reads a to h left to right and 8 to 1 top to bottom from White', () => {
    expect(edgeLabels('white')).toEqual({ files: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], ranks: ['8', '7', '6', '5', '4', '3', '2', '1'] })
  })

  it('turns both around from Black', () => {
    expect(edgeLabels('black')).toEqual({ files: ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'], ranks: ['1', '2', '3', '4', '5', '6', '7', '8'] })
  })
})

describe('isLit', () => {
  it('lights a whole column, a whole row or one square', () => {
    expect(isLit('e1', { kind: 'file', target: 'e' })).toBe(true)
    expect(isLit('d1', { kind: 'file', target: 'e' })).toBe(false)
    expect(isLit('h4', { kind: 'rank', target: '4' })).toBe(true)
    expect(isLit('e4', { kind: 'square', target: 'e4' })).toBe(true)
    expect(isLit('e5', { kind: 'square', target: 'e4' })).toBe(false)
    expect(isLit('e4', null)).toBe(false)
  })
})

describe('INTRO_SCREENS', () => {
  it('goes letter, number, both, then the same square from Black: four screens', () => {
    expect(INTRO_SCREENS.map((s) => s.key)).toEqual(['file', 'rank', 'square', 'black'])
    expect(INTRO_SCREENS.map((s) => s.orientation)).toEqual(['white', 'white', 'white', 'black'])
  })

  it('asks for e4, where the first lesson moved its pawn', () => {
    const square = INTRO_SCREENS.find((s) => s.key === 'square')
    expect(square && isCoordinateHit(square.question, 'e4')).toBe(true)
  })
})
