import { describe, expect, it } from 'vitest'
import { isStyleArchetype } from '@/lib/archetypes'

describe('isStyleArchetype', () => {
  it('accepts the canonical keys only', () => {
    expect(isStyleArchetype('Solid')).toBe(true)
    expect(isStyleArchetype('Aggressive')).toBe(true)
  })

  it('rejects display names and empty values', () => {
    expect(isStyleArchetype('O Atacante')).toBe(false)
    expect(isStyleArchetype(null)).toBe(false)
    expect(isStyleArchetype(undefined)).toBe(false)
  })
})
