import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, byCatalogOrder, firstTutorial, nextTutorial } from '../TutorialSequence'

const course = (slug: string, name: string, isTutorial: boolean, language = 'pt') => ({ slug, name, isTutorial, language })
const firstSteps = course(FIRST_STEPS_SLUG, 'Primeiros passos: como as peças se movem', true)
const fundamentals = course(FUNDAMENTALS_SLUG, 'Fundamentos: do primeiro lance à primeira abertura', true)
const bishop = course('abertura-do-bispo', 'Abertura do Bispo', false)

describe('TutorialSequence', () => {
  it('should put the tutorials first, in the order a beginner takes them, even against the alphabet', () => {
    // "Fundamentos" sorts before "Primeiros passos" by name; the beginner needs the other way.
    expect([bishop, fundamentals, firstSteps].sort(byCatalogOrder).map((c) => c.slug)).toEqual([FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, 'abertura-do-bispo'])
  })

  it('should put a tutorial outside the sequence after the known ones, and keep the courses in the order they came', () => {
    const other = course('outro-tutorial', 'A outro', true)
    const caro = course('caro-kann', 'Caro-Kann', false)
    expect([caro, other, fundamentals, bishop, firstSteps].sort(byCatalogOrder).map((c) => c.slug)).toEqual([
      FIRST_STEPS_SLUG,
      FUNDAMENTALS_SLUG,
      'outro-tutorial',
      'caro-kann',
      'abertura-do-bispo',
    ])
  })

  it('should start a beginner on how the pieces move', () => {
    expect(firstTutorial([bishop, fundamentals, firstSteps])?.slug).toBe(FIRST_STEPS_SLUG)
    expect(firstTutorial([bishop, fundamentals])?.slug).toBe(FUNDAMENTALS_SLUG)
    expect(firstTutorial([bishop])).toBeNull()
  })

  it('should lead from the first steps to the fundamentals, and from the fundamentals to no other tutorial', () => {
    const catalog = [bishop, fundamentals, firstSteps]
    expect(nextTutorial(catalog, FIRST_STEPS_SLUG)?.slug).toBe(FUNDAMENTALS_SLUG)
    expect(nextTutorial(catalog, FUNDAMENTALS_SLUG)).toBeNull()
  })

  it('should not send a student to a tutorial missing from the catalog or written in another language', () => {
    expect(nextTutorial([firstSteps, bishop], FIRST_STEPS_SLUG)).toBeNull()
    const english = course(FUNDAMENTALS_SLUG, 'Fundamentals', true, 'en')
    expect(nextTutorial([firstSteps, english], FIRST_STEPS_SLUG)).toBeNull()
  })
})
