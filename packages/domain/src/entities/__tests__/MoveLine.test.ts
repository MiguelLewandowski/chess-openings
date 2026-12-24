import { describe, it, expect } from 'vitest'
import { mainLine } from '../MoveLine'

const node = (id: string, parentId: string | null, san: string) => ({ id, parentId, san, fen: `fen-${id}` })

describe('mainLine', () => {
  it('should return an empty line when there are no moves', () => {
    expect(mainLine([])).toEqual([])
  })

  it('should follow the first child by id at every branch', () => {
    const moves = [
      node('c', 'a', 'e5'),
      node('a', null, 'c4'),
      node('d', 'a', 'c5'), // variation: created after the main continuation
      node('e', 'c', 'Nc3'),
    ]
    expect(mainLine(moves).map((m) => m.san)).toEqual(['c4', 'e5', 'Nc3'])
  })
})
