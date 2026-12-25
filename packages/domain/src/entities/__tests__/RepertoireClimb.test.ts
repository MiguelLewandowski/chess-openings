import { describe, expect, it } from 'vitest'
import { climbedGaps } from '../RepertoireClimb'
import type { RepertoireGap } from '../RepertoireGap'

const gap = (key: string, reach: number): RepertoireGap => ({ key, line: key.split(' '), moveNumber: 2, reach, cost: 0.2, games: 5000 })
const readings = {
  UP_TO_1000: { gaps: [gap('d4 g6', 0.021)] },
  FROM_1000: { gaps: [gap('d4 c5', 0.034), gap('d4 g6', 0.0337)] },
  FROM_1400: { gaps: [gap('d4 g6', 0.0461), gap('d4 e6', 0.0465), gap('d4 c5', 0.032)] },
  FROM_1800: { gaps: [gap('d4 e6', 0.0762)] },
}

describe('climbedGaps', () => {
  it('lists what only the new band meets often, with how often each band does', () => {
    expect(climbedGaps('white', readings, 'FROM_1000', 'FROM_1400')).toEqual([
      { color: 'white', line: ['d4', 'e6'], reach: { UP_TO_1000: 0, FROM_1000: 0, FROM_1400: 0.0465, FROM_1800: 0.0762 } },
    ])
  })

  it('leaves out what was almost as common before', () => {
    const grew = (before: number, after: number) => climbedGaps('black', { ...readings, FROM_1000: { gaps: [gap('d4 d5 Nf3', before)] }, FROM_1400: { gaps: [gap('d4 d5 Nf3', after)] } }, 'FROM_1000', 'FROM_1400').length
    expect(grew(1 / 31, 1 / 27)).toBe(0)
    expect(grew(0.03, 0.044)).toBe(0)
    expect(grew(0.03, 0.045)).toBe(1)
  })

  it('has nothing to tell who stayed or went down', () => {
    expect(climbedGaps('white', readings, 'FROM_1400', 'FROM_1400')).toEqual([])
    expect(climbedGaps('white', readings, 'FROM_1400', 'FROM_1000')).toEqual([])
  })
})
