import { describe, expect, it } from 'vitest'
import { DEFAULT_NOTATION, formatMoves, parseNotationStyle } from '@/lib/notation-preference'

describe('parseNotationStyle', () => {
  it('defaults to notation for a missing or unknown value', () => {
    expect(DEFAULT_NOTATION).toBe('algebraic')
    expect(parseNotationStyle(null)).toBe('algebraic')
    expect(parseNotationStyle('')).toBe('algebraic')
    expect(parseNotationStyle('klingon')).toBe('algebraic')
  })

  it('keeps a stored choice, including the old default the student picked on purpose', () => {
    expect(parseNotationStyle('words')).toBe('words')
    expect(parseNotationStyle('algebraic')).toBe('algebraic')
  })
})

describe('formatMoves', () => {
  it('spells moves out for words and leaves the notation for algebraic', () => {
    expect(formatMoves('Jogamos 2.Cf3.', 'words')).toBe('Jogamos 2. cavalo para f3.')
    expect(formatMoves('Jogamos 2.Cf3.', 'algebraic')).toBe('Jogamos 2.Cf3.')
  })
})
