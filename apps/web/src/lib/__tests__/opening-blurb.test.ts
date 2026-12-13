import { describe, it, expect } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { openingBlurb } from '../opening-blurb'

const lesson = (branch: string | null) => ({ branch })
const pt = messagesFor('pt').openings.cover

describe('openingBlurb', () => {
  it('should keep a real description', () => {
    expect(openingBlurb('Uma defesa sólida contra 1.e4.', [lesson('2.d4')], 'pt', pt)).toBe('Uma defesa sólida contra 1.e4.')
  })

  it('should drop the importer placeholder and describe the branches instead', () => {
    expect(openingBlurb('Auto-imported', [lesson('2.d4'), lesson('2.d4'), lesson('2.Cf3')], 'pt', pt)).toBe(
      'Linhas contra 2.d4 e 2.Cf3.',
    )
  })

  it('should treat a blank description as missing', () => {
    expect(openingBlurb('   ', [lesson('2.d4')], 'pt', pt)).toBe('Linhas contra 2.d4.')
  })

  it('should list at most three branches and count the rest', () => {
    const lessons = ['2.d4', '2.Cf3', '2.Cc3', '2.d3', '2.c4'].map(lesson)
    expect(openingBlurb(null, lessons, 'pt', pt)).toBe('Linhas contra 2.d4, 2.Cf3, 2.Cc3 e mais 2.')
  })

  it('should write the sentence in the interface language', () => {
    const lessons = ['2.d4', '2.Nf3', '2.Nc3', '2.d3', '2.c4'].map(lesson)
    expect(openingBlurb(null, lessons, 'en', messagesFor('en').openings.cover)).toBe(
      'Lines against 2.d4, 2.Nf3, 2.Nc3, and 2 more.',
    )
    expect(openingBlurb(null, [lesson('2.d4'), lesson('2.Cf3')], 'es', messagesFor('es').openings.cover)).toBe(
      'Líneas contra 2.d4 y 2.Cf3.',
    )
  })

  it('should return null when there is neither a description nor branches', () => {
    expect(openingBlurb('auto-imported', [lesson(null), lesson(null)], 'pt', pt)).toBeNull()
    expect(openingBlurb(null, [], 'pt', pt)).toBeNull()
  })
})
