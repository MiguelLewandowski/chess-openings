import { describe, it, expect } from 'vitest'
import { openingBlurb } from '../opening-blurb'

const lesson = (branch: string | null) => ({ branch })

describe('openingBlurb', () => {
  it('should keep a real description', () => {
    expect(openingBlurb('Uma defesa sólida contra 1.e4.', [lesson('2.d4')])).toBe('Uma defesa sólida contra 1.e4.')
  })

  it('should drop the importer placeholder and describe the branches instead', () => {
    expect(openingBlurb('Auto-imported', [lesson('2.d4'), lesson('2.d4'), lesson('2.Cf3')])).toBe(
      'Linhas contra 2.d4 e 2.Cf3.',
    )
  })

  it('should treat a blank description as missing', () => {
    expect(openingBlurb('   ', [lesson('2.d4')])).toBe('Linhas contra 2.d4.')
  })

  it('should list at most three branches and count the rest', () => {
    const lessons = ['2.d4', '2.Cf3', '2.Cc3', '2.d3', '2.c4'].map(lesson)
    expect(openingBlurb(null, lessons)).toBe('Linhas contra 2.d4, 2.Cf3, 2.Cc3 e mais 2.')
  })

  it('should return null when there is neither a description nor branches', () => {
    expect(openingBlurb('auto-imported', [lesson(null), lesson(null)])).toBeNull()
    expect(openingBlurb(null, [])).toBeNull()
  })
})
