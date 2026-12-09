import { describe, expect, it } from 'vitest'
import { DEFAULT_NOTATION, formatMoves, parseNotationStyle } from '@/lib/notation-preference'

describe('parseNotationStyle', () => {
  it('defaults to words for a missing or unknown value', () => {
    expect(DEFAULT_NOTATION).toBe('words')
    expect(parseNotationStyle(null)).toBe('words')
    expect(parseNotationStyle('')).toBe('words')
    expect(parseNotationStyle('klingon')).toBe('words')
  })

  it('keeps a stored choice', () => {
    expect(parseNotationStyle('algebraic')).toBe('algebraic')
    expect(parseNotationStyle('words')).toBe('words')
  })
})

describe('formatMoves', () => {
  it('spells moves out for words and leaves the notation for algebraic', () => {
    expect(formatMoves('Jogamos 2.Cf3.', 'words')).toBe('Jogamos 2. cavalo para f3.')
    expect(formatMoves('Jogamos 2.Cf3.', 'algebraic')).toBe('Jogamos 2.Cf3.')
  })
})
