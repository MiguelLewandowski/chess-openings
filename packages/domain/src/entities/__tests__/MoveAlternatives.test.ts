import { describe, expect, it } from 'vitest'
import { alternativesTo, parseMoveAlternatives, readAlternativeTags, writeAlternativeTags, type MeasuredMove } from '../MoveAlternatives'

const move = (san: string, share: number, evaluation: number, line: string[] = ['e5', 'd4']): MeasuredMove => ({ san, share, evaluation, line })

describe('alternativesTo', () => {
  it('should call a move that loses up to 0.30 as good as the book, however rare', () => {
    expect(alternativesTo(move('Qe2', 0.04, 0.42), [move('O-O', 0.4, 0.6), move('a4', 0.01, 0.12), move('h3', 0.3, 0.11)])).toEqual({
      also: [{ san: 'O-O', share: 0.4 }, { san: 'a4', share: 0.01 }],
      miss: [],
    })
  })

  it('should list a mistake only when it is popular and loses a pawn or more', () => {
    const book = move('Qh5+', 0.1, 2.04)
    const result = alternativesTo(book, [move('dxe5', 0.623, 0.13, ['fxe5', 'Qh5+', 'g6']), move('Bg3', 0.04, -0.06), move('Nf3', 0.2, 1.05), book])
    expect(result).toEqual({ also: [], miss: [{ san: 'dxe5', share: 0.623, loss: 1.91, line: ['fxe5', 'Qh5+'] }] })
  })

  it('should have nothing to say when every other move is just a bit worse', () => {
    expect(alternativesTo(move('e4', 0.5, 0.4), [move('d3', 0.5, -0.2)])).toBeNull()
  })

  it('should cut the punishing line after its last capture or check, within 2 to 6 plies', () => {
    const lineOf = (line: string[]) => alternativesTo(move('e4', 0.5, 3), [move('f3', 0.5, 0, line)])?.miss[0].line
    expect(lineOf(['Nxe4', 'd3', 'Nf6', 'Be2', 'O-O'])).toEqual(['Nxe4', 'd3'])
    expect(lineOf(['a', 'b', 'c', 'd', 'e', 'f', 'Qxg7#'])).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(lineOf(['Qh4#'])).toEqual(['Qh4#'])
  })
})

describe('alternative tags', () => {
  const alternatives = {
    also: [{ san: 'O-O', share: 0.29 }, { san: 'e8=Q+', share: 0 }],
    miss: [{ san: 'dxe5', share: 0.623, loss: 1.91, line: ['fxe5', 'Qh5+', 'g6'] }],
  }

  it('should read back what it writes', () => {
    const text = writeAlternativeTags(alternatives)
    expect(text).toBe('[%also O-O:0.29,e8=Q+:0] [%miss dxe5:0.623:1.91:fxe5/Qh5+/g6]')
    expect(readAlternativeTags({ also: 'O-O:0.29,\ne8=Q+:0', miss: 'dxe5:0.623:1.91:fxe5/Qh5+/g6' })).toEqual(alternatives)
  })

  it('should be null without tags and refuse a broken one', () => {
    expect(readAlternativeTags({})).toBeNull()
    expect(() => readAlternativeTags({ also: 'O-O' })).toThrow('O-O')
    expect(() => readAlternativeTags({ miss: 'dxe5:0.6:muito:fxe5' })).toThrow('dxe5')
  })
})

describe('parseMoveAlternatives', () => {
  it('should accept the contract and turn anything else into null', () => {
    const value = { also: [{ san: 'O-O', share: 0.2 }], miss: [] }
    expect(parseMoveAlternatives(value)).toEqual(value)
    for (const other of [null, undefined, 'x', {}, { Bb5: 'Explicação' }, { also: [{ san: 1 }], miss: [] }, { also: [], miss: [{ san: 'e4', share: 0.1, loss: 1 }] }]) {
      expect(parseMoveAlternatives(other)).toBeNull()
    }
  })
})
