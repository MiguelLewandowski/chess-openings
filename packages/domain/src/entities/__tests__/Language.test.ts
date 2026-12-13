import { describe, it, expect } from 'vitest'
import { DEFAULT_LANGUAGE, LANGUAGES, parseLanguage, languageFirst } from '../Language'

describe('parseLanguage', () => {
  it('reads the two-letter codes, in any case and with a region', () => {
    expect(parseLanguage('en')).toBe('en')
    expect(parseLanguage('ES')).toBe('es')
    expect(parseLanguage('pt-BR')).toBe('pt')
    expect(parseLanguage('en_US')).toBe('en')
    expect(parseLanguage('es-419')).toBe('es')
  })

  it('reads the name of the language, in English and in Portuguese, as typed in a command line', () => {
    expect(parseLanguage('English')).toBe('en')
    expect(parseLanguage('inglês')).toBe('en')
    expect(parseLanguage('Español')).toBe('es')
    expect(parseLanguage('espanhol')).toBe('es')
    expect(parseLanguage('Português')).toBe('pt')
  })

  it('gives null for a language the app does not have', () => {
    expect(parseLanguage('fr')).toBeNull()
    expect(parseLanguage('')).toBeNull()
    expect(parseLanguage('  ')).toBeNull()
  })

  it('has Portuguese as the default, and it is one of the languages', () => {
    expect(DEFAULT_LANGUAGE).toBe('pt')
    expect(LANGUAGES).toContain(DEFAULT_LANGUAGE)
  })
})

describe('languageFirst', () => {
  const courses = [
    { name: 'Defesa Francesa', language: 'pt' as const },
    { name: 'Caro-Kann Defence', language: 'en' as const },
    { name: 'Abertura do Bispo', language: 'pt' as const },
    { name: 'Defensa Siciliana', language: 'es' as const },
  ]

  it('puts the courses in the chosen language first, keeping the order inside each group', () => {
    expect(languageFirst(courses, 'en').map((c) => c.name)).toEqual([
      'Caro-Kann Defence',
      'Defesa Francesa',
      'Abertura do Bispo',
      'Defensa Siciliana',
    ])
    expect(languageFirst(courses, 'pt').map((c) => c.name)).toEqual([
      'Defesa Francesa',
      'Abertura do Bispo',
      'Caro-Kann Defence',
      'Defensa Siciliana',
    ])
  })

  it('does not change the list it was given', () => {
    const before = courses.map((c) => c.name)
    languageFirst(courses, 'es')
    expect(courses.map((c) => c.name)).toEqual(before)
  })
})
