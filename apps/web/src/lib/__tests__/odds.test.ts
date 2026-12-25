import { describe, expect, it } from 'vitest'
import { odds } from '../odds'

describe('a share of the games, in numbers one can picture', () => {
  it('takes the closest simple ratio', () => {
    expect(odds(0.34)).toEqual({ k: 1, n: 3 })
    expect(odds(0.13)).toEqual({ k: 1, n: 8 })
    expect(odds(0.97)).toEqual({ k: 9, n: 10 })
  })

  it('says nothing of a rare move or without a measure', () => {
    expect(odds(0.05)).toBeNull()
    expect(odds(null)).toBeNull()
  })
})
