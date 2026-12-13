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
    expect(formatMoves('Jogamos 2.Cf3.', 'words', 'pt')).toBe('Jogamos 2. cavalo para f3.')
    expect(formatMoves('Jogamos 2.Cf3.', 'algebraic', 'pt')).toBe('Jogamos 2.Cf3.')
  })

  it('spells moves out in the language given', () => {
    expect(formatMoves('We play 2.Nf3.', 'words', 'en')).toBe('We play 2. knight to f3.')
    expect(formatMoves('Jugamos 2.Cf3.', 'words', 'es')).toBe('Jugamos 2. caballo a f3.')
    expect(formatMoves('We play 2.Nf3.', 'algebraic', 'en')).toBe('We play 2.Nf3.')
  })
})
