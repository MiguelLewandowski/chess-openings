import { describe, expect, it } from 'vitest'
import { lineChanged } from '../LineChange'

const ITALIAN = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']

describe('lineChanged', () => {
  it('is false for the same line', () => {
    expect(lineChanged(ITALIAN, [...ITALIAN])).toBe(false)
  })

  it('is false for a line that only got shorter: the student has seen all of it', () => {
    expect(lineChanged(ITALIAN, ['e4', 'e5', 'Nf3'])).toBe(false)
  })

  it('is true with new moves at the end or another one on the way', () => {
    expect(lineChanged(ITALIAN, [...ITALIAN, 'Bc5'])).toBe(true)
    expect(lineChanged(ITALIAN, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])).toBe(true)
    expect(lineChanged(ITALIAN, ['e4', 'e5', 'Bc4'])).toBe(true)
  })

  it('has nothing to say of a lesson left without a line, and is true for one that gains it', () => {
    expect(lineChanged(ITALIAN, [])).toBe(false)
    expect(lineChanged([], [])).toBe(false)
    expect(lineChanged([], ITALIAN)).toBe(true)
  })
})
