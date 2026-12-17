import { describe, expect, it } from 'vitest'
import { judgePracticeMove } from '../PracticeMove'

const node = (id: string, parentId: string | null, san: string, isOpponentResponse = false) => ({ id, parentId, san, isOpponentResponse })

// The Lucena practice: Rd4 is the book's move; Rd5 and Rd3 also win (two plies slower) and are
// written as single-move variations, without a continuation of their own.
const LUCENA = [
  node('a1', null, 'Rd4'),
  node('a2', 'a1', 'Ra1', true),
  node('a3', 'a2', 'Kc7'),
  node('b1', null, 'Rd5'),
  node('c1', null, 'Rd3'),
]

describe('judgePracticeMove', () => {
  it('should follow the line when the student plays the book move', () => {
    expect(judgePracticeMove(LUCENA, null, 'Rd4')).toEqual({ kind: 'line', node: LUCENA[0] })
  })

  it('should accept a move written without a continuation and carry on from the book move', () => {
    expect(judgePracticeMove(LUCENA, null, 'Rd5')).toEqual({ kind: 'alternative', node: LUCENA[0], played: LUCENA[3] })
  })

  it('should follow an alternative that has a continuation of its own', () => {
    const moves = [...LUCENA, node('b2', 'b1', 'Ra1', true)]
    expect(judgePracticeMove(moves, null, 'Rd5')).toEqual({ kind: 'line', node: moves[3] })
  })

  it('should treat every answer of the last step as the end of the line, not as an alternative', () => {
    const lastStep = [node('k1', null, 'Kxg8'), node('k2', null, 'Kxg8+')]
    expect(judgePracticeMove(lastStep, null, 'Kxg8+')).toEqual({ kind: 'line', node: lastStep[1] })
  })

  it('should miss a move that is not in the tree', () => {
    expect(judgePracticeMove(LUCENA, null, 'Rd6')).toEqual({ kind: 'miss' })
  })

  it('should only look at the moves of the current position', () => {
    expect(judgePracticeMove(LUCENA, 'a2', 'Kc7')).toEqual({ kind: 'line', node: LUCENA[2] })
    expect(judgePracticeMove(LUCENA, 'a2', 'Rd5')).toEqual({ kind: 'miss' })
  })
})
