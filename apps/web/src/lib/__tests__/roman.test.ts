import { describe, it, expect } from 'vitest'
import { toRoman } from '../roman'

describe('toRoman', () => {
  it('writes the chapter numbers of the menu', () => {
    expect([1, 2, 3, 4, 5, 9, 10, 14].map(toRoman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'IX', 'X', 'XIV'])
  })
})
