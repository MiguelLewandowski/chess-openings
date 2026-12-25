import { describe, expect, it } from 'vitest'
import { initialOf } from '../initial'

describe('initialOf', () => {
  it('takes the first letter of the name', () => {
    expect(initialOf('ana')).toBe('A')
    expect(initialOf('Élida')).toBe('É')
  })

  it('skips an emoji before the name', () => {
    expect(initialOf('👩‍🚀Max')).toBe('M')
  })

  it('never splits a character when there is no letter', () => {
    expect(initialOf('👑')).toBe('👑')
    expect(initialOf('')).toBe('')
  })
})
