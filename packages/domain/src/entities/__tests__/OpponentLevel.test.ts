import { describe, expect, it } from 'vitest'
import { FIRST_OPPONENT, OPPONENT_LEVELS } from '../OpponentLevel'

describe('OPPONENT_LEVELS', () => {
  it('go from the weakest to the strongest', () => {
    const ratings = OPPONENT_LEVELS.map((level) => Number(level.slice(1)))
    expect(ratings).toEqual([...ratings].sort((a, b) => a - b))
  })

  it('leave someone easier than the first opponent', () => {
    expect(OPPONENT_LEVELS.indexOf(FIRST_OPPONENT)).toBe(1)
  })
})
