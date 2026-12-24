import { describe, it, expect } from 'vitest'
import { normalizeEmail } from '../Email'

describe('normalizeEmail', () => {
  it('gives one spelling to the same address', () => {
    for (const typed of ['ana@example.com', 'Ana@Example.com', '  ANA@example.com ']) expect(normalizeEmail(typed)).toBe('ana@example.com')
  })
})
