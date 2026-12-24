import { describe, expect, it } from 'vitest'
import { drawOpeningStart } from '../OpeningStart'

const LONDON = 'sistema-londres'
const replies = { '1...d5': 53, '1...Cf6': 12, '1...e6': 10, '1...e5': 7 }
const draw = (studied: (string | null)[], at: number) => drawOpeningStart(LONDON, { studied, replies }, () => at)?.line.join(' ')

describe('drawOpeningStart', () => {
  it('starts from the only branch the student has studied, whatever the draw', () => {
    expect(draw(['1...e6'], 0)).toBe('d4 e6 Bf4')
    expect(draw(['1...e6'], 0.999)).toBe('d4 e6 Bf4')
  })

  it('draws among the studied branches by how often each reply is played', () => {
    // 53 out of 65 for 1...d5.
    expect(draw(['1...d5', '1...Cf6'], 0.8)).toBe('d4 d5 Bf4')
    expect(draw(['1...d5', '1...Cf6'], 0.83)).toBe('d4 Nf6 Bf4')
  })

  it('uses every branch when none was studied, and equal chances when nobody measured them', () => {
    expect(draw([null], 0.99)).toBe('d4 e5 dxe5')
    expect(drawOpeningStart(LONDON, { studied: [], replies: {} }, () => 0.26)?.line.join(' ')).toBe('d4 Nf6 Bf4')
  })

  it('knows the side of each course, and has nothing for an endgame book', () => {
    expect(drawOpeningStart('defesa-francesa-equilibrado', { studied: ['2.e5'], replies: {} }, () => 0)).toEqual({ color: 'black', line: ['e4', 'e6', 'e5', 'd6'] })
    expect(drawOpeningStart('finais-de-torre-classicos', { studied: [], replies: {} }, () => 0)).toBeNull()
  })
})
