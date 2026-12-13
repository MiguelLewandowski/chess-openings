import { describe, it, expect } from 'vitest'
import { format, plural, formatNumber } from '../format'

describe('format', () => {
  it('fills the named slots', () => {
    expect(format('Olá, {name}! Você tem {count} revisões.', { name: 'Ana', count: 3 })).toBe('Olá, Ana! Você tem 3 revisões.')
  })

  it('leaves a slot without value as written, so a missing value shows up in review', () => {
    expect(format('Oi, {name}', {})).toBe('Oi, {name}')
  })
})

describe('plural', () => {
  const lessons = { one: '{count} lição', other: '{count} lições' }

  it('picks the form by the rules of each language', () => {
    expect(plural('pt', 1, lessons)).toBe('1 lição')
    expect(plural('pt', 0, lessons)).toBe('0 lições')
    expect(plural('pt', 2, lessons)).toBe('2 lições')
    expect(plural('en', 1, { one: '{count} lesson', other: '{count} lessons' })).toBe('1 lesson')
    expect(plural('en', 0, { one: '{count} lesson', other: '{count} lessons' })).toBe('0 lessons')
  })

  it('writes the number the way the language does', () => {
    expect(plural('pt', 1500, lessons)).toBe('1.500 lições')
    expect(plural('en', 1500, { one: '{count} lesson', other: '{count} lessons' })).toBe('1,500 lessons')
  })
})

describe('formatNumber', () => {
  it('uses the separators of each language', () => {
    expect(formatNumber('pt', 1.5, { minimumFractionDigits: 1 })).toBe('1,5')
    expect(formatNumber('en', 1.5, { minimumFractionDigits: 1 })).toBe('1.5')
    // Neutral Latin American Spanish (es-419) writes the decimal point, like Mexico.
    expect(formatNumber('es', 1.5, { minimumFractionDigits: 1 })).toBe('1.5')
  })
})
