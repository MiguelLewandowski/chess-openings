import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG } from '@chess-openings/domain'
import { tutorialEnd } from '@/lib/tutorial-end'

const course = (slug: string, name: string, isTutorial: boolean) => ({ slug, name, isTutorial, language: 'pt' as const })
const firstSteps = course(FIRST_STEPS_SLUG, 'Primeiros passos: como as peças se movem', true)
const fundamentals = course(FUNDAMENTALS_SLUG, 'Fundamentos: do primeiro lance à primeira abertura', true)
const bishop = course('abertura-do-bispo', 'Abertura do Bispo', false)

describe('tutorialEnd', () => {
  it('should send whoever finishes how the pieces move to the fundamentals, by its short name', () => {
    expect(tutorialEnd([bishop, fundamentals, firstSteps], FIRST_STEPS_SLUG)).toEqual({
      kind: 'tutorial',
      url: `/openings/${FUNDAMENTALS_SLUG}`,
      name: 'Fundamentos',
    })
  })

  it('should send whoever finishes the fundamentals to pick an opening', () => {
    expect(tutorialEnd([bishop, fundamentals, firstSteps], FUNDAMENTALS_SLUG)).toEqual({ kind: 'openings', url: '/openings' })
  })

  it('should send to the openings when the next tutorial is not in the catalog yet', () => {
    expect(tutorialEnd([bishop, firstSteps], FIRST_STEPS_SLUG)).toEqual({ kind: 'openings', url: '/openings' })
  })
})
