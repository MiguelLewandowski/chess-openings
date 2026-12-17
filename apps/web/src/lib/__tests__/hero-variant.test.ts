import { describe, expect, it } from 'vitest'
import { parseHeroVariant } from '@/lib/hero-variant'

describe('parseHeroVariant', () => {
  it('reads the three variants, whatever the case', () => {
    expect(parseHeroVariant('a')).toBe('a')
    expect(parseHeroVariant('B')).toBe('b')
    expect(parseHeroVariant(' c ')).toBe('c')
  })

  it('keeps the current landing without the parameter or with anything else', () => {
    expect(parseHeroVariant(undefined)).toBeNull()
    expect(parseHeroVariant('')).toBeNull()
    expect(parseHeroVariant('d')).toBeNull()
    expect(parseHeroVariant('abc')).toBeNull()
  })

  it('takes the first value of a repeated parameter', () => {
    expect(parseHeroVariant(['b', 'a'])).toBe('b')
  })
})
