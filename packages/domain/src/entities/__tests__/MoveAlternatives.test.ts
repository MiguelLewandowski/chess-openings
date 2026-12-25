import { describe, expect, it } from 'vitest'
import { alternativesTo, hasOneAnswer, parseMoveAlternatives, readAlternativeTags, writeAlternativeTags, type MeasuredMove } from '../MoveAlternatives'

const move = (san: string, share: number, evaluation: number, line: string[] = ['e5', 'd4']): MeasuredMove => ({ san, share, evaluation, line })

describe('alternativesTo', () => {
  it('should call a move that loses up to 0.30 as good as the book, however rare', () => {
    expect(alternativesTo(move('Qe2', 0.04, 0.42), [move('O-O', 0.4, 0.6), move('a4', 0.01, 0.12), move('h3', 0.04, 0.11)])).toEqual({
      also: [{ san: 'O-O', share: 0.4 }, { san: 'a4', share: 0.01 }],
      miss: [],
    })
  })

  it('should list a mistake that loses a pawn or more only when it is popular', () => {
    const book = move('Qh5+', 0.1, 2.04)
    const result = alternativesTo(book, [move('dxe5', 0.623, 0.13, ['fxe5', 'Qh5+', 'g6']), move('Bg3', 0.04, -0.06), book])
    expect(result).toEqual({ also: [], miss: [{ san: 'dxe5', share: 0.623, loss: 1.91, line: ['fxe5', 'Qh5+'] }] })
  })

  it('should keep apart the popular mistakes that lose less than a pawn', () => {
    // 7.Ngf3, the first question of the London course: half of the players let ...e5 through.
    const book = move('Ngf3', 0.343, 0.5)
    const result = alternativesTo(book, [move('c4', 0.037, 0.2), move('c3', 0.337, -0.01, ['e5', 'Bb5', 'e4']), move('Bd3', 0.168, -0.23, ['e5', 'dxe5', 'Nxe5']), move('Ne2', 0.04, -0.3)])
    expect(result).toEqual({
      also: [{ san: 'c4', share: 0.037 }],
      miss: [],
      slip: [
        { san: 'c3', share: 0.337, loss: 0.51, line: ['e5', 'Bb5', 'e4'] },
        { san: 'Bd3', share: 0.168, loss: 0.73, line: ['e5', 'dxe5', 'Nxe5'] },
      ],
    })
  })

  it('should answer with empty lists when a measured position has nothing to tell', () => {
    expect(alternativesTo(move('e4', 0.9, 0.4), [move('d3', 0.04, -0.2)])).toEqual({ also: [], miss: [] })
  })

  it('should cut the punishing line after its last capture or check, within 2 to 6 plies', () => {
    const lineOf = (line: string[]) => alternativesTo(move('e4', 0.5, 3), [move('f3', 0.5, 0, line)])?.miss[0].line
    expect(lineOf(['Nxe4', 'd3', 'Nf6', 'Be2', 'O-O'])).toEqual(['Nxe4', 'd3'])
    expect(lineOf(['a', 'b', 'c', 'd', 'e', 'f', 'Qxg7#'])).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
    expect(lineOf(['Qh4#'])).toEqual(['Qh4#'])
  })
})

describe('hasOneAnswer', () => {
  // Black to move in the Advance French, measured in real games of the course's level.
  const BD7 = { also: [{ san: 'Qb6', share: 0.483 }, { san: 'cxd4', share: 0.136 }, { san: 'Nge7', share: 0.103 }], miss: [] }
  const NXE5 = { also: [], miss: [{ san: 'Qb6', share: 0.227, loss: 1.68, line: ['Bxc6'] }, { san: 'a6', share: 0.173, loss: 1.61, line: ['Ba4'] }] }

  it('should not ask 5...Bd7, where 72% play another move that is as good', () => {
    expect(hasOneAnswer(0.122, BD7)).toBe(false)
  })

  it('should ask 6...Nxe5, the only good move, found by 34%', () => {
    expect(hasOneAnswer(0.34, NXE5)).toBe(true)
  })

  it('should not ask what most players already know, nor what nobody measured', () => {
    expect(hasOneAnswer(0.8, { also: [], miss: [] })).toBe(false)
    expect(hasOneAnswer(0.79, { also: [], miss: [] })).toBe(true)
    expect(hasOneAnswer(null, NXE5)).toBe(false)
    expect(hasOneAnswer(0.34, null)).toBe(false)
  })

  it('should add up the other good moves, up to 25%', () => {
    const also = (...shares: number[]) => ({ also: shares.map((share, i) => ({ san: `N${i}`, share })), miss: [] })
    expect(hasOneAnswer(0.5, also(0.1, 0.15))).toBe(true)
    expect(hasOneAnswer(0.5, also(0.1, 0.151))).toBe(false)
  })

  it('should count among them the moves that lose less than half a pawn', () => {
    const withSlip = (loss: number) => ({ also: [{ san: 'c3', share: 0.1 }], miss: [], slip: [{ san: 'Bd3', share: 0.2, loss, line: ['e5'] }] })
    expect(hasOneAnswer(0.5, withSlip(0.49))).toBe(false)
    expect(hasOneAnswer(0.5, withSlip(0.5))).toBe(true)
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

  it('should carry the small mistakes and the reasons, whatever the sentence has', () => {
    const explained = {
      also: [],
      miss: [{ ...alternatives.miss[0], why: 'Abre a diagonal do seu rei: a dama entra em h5, com xeque.' }],
      slip: [{ san: 'c3', share: 0.337, loss: 0.51, line: ['e5'], why: 'Defende d4, mas deixa passar 7...e5!' }, { san: 'Bd3', share: 0.168, loss: 0.73, line: ['e5'] }],
    }
    const text = writeAlternativeTags(explained)
    expect(text).toBe(
      '[%miss dxe5:0.623:1.91:fxe5/Qh5+/g6] [%slip c3:0.337:0.51:e5,Bd3:0.168:0.73:e5] ' +
        '[%why dxe5: Abre a diagonal do seu rei: a dama entra em h5, com xeque. | c3: Defende d4, mas deixa passar 7...e5!]',
    )
    const tag = (name: string) => new RegExp(`\\[%${name} ([^\\]]+)\\]`).exec(text)?.[1]
    expect(readAlternativeTags({ miss: tag('miss'), slip: tag('slip'), why: tag('why')?.replace('mas ', 'mas\n') })).toEqual(explained)
  })

  it('should carry a move that ends the game, which has no reply', () => {
    const stalemate = { also: [], miss: [{ san: 'Qc7', share: 0, loss: 10, line: [], why: 'Afoga o rei preto: empate.' }] }
    expect(writeAlternativeTags(stalemate)).toBe('[%miss Qc7:0:10:] [%why Qc7: Afoga o rei preto: empate.]')
    expect(readAlternativeTags({ miss: 'Qc7:0:10:', why: 'Qc7: Afoga o rei preto: empate.' })).toEqual(stalemate)
    expect(parseMoveAlternatives(stalemate)).toEqual(stalemate)
    expect(() => readAlternativeTags({ miss: 'Qc7:0:10' })).toThrow('Qc7')
  })

  it('should tell a measured position with nothing to say from one nobody measured', () => {
    expect(writeAlternativeTags({ also: [], miss: [] })).toBe('[%also -]')
    expect(readAlternativeTags({ also: '-' })).toEqual({ also: [], miss: [] })
  })

  it('should refuse a reason that is too long, unreadable or for a move that is not listed', () => {
    const slip = 'c3:0.337:0.51:e5'
    expect(() => readAlternativeTags({ slip, why: `c3: ${'a'.repeat(141)}` })).toThrow('141')
    expect(() => readAlternativeTags({ slip, why: 'c3 deixa passar' })).toThrow('c3 deixa passar')
    expect(() => readAlternativeTags({ slip, why: 'Bd3: deixa passar' })).toThrow('Bd3')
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
    const withSlip = { ...value, slip: [{ san: 'c3', share: 0.3, loss: 0.5, line: ['e5'], why: 'Deixa passar.' }] }
    expect(parseMoveAlternatives(withSlip)).toEqual(withSlip)
    expect(parseMoveAlternatives({ ...value, slip: [{ san: 'c3' }] })).toBeNull()
    for (const other of [null, undefined, 'x', {}, { Bb5: 'Explicação' }, { also: [{ san: 1 }], miss: [] }, { also: [], miss: [{ san: 'e4', share: 0.1, loss: 1 }] }]) {
      expect(parseMoveAlternatives(other)).toBeNull()
    }
  })
})
