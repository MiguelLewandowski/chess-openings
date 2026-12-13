import { describe, it, expect } from 'vitest'
import { courseScreen, groupByLanguage, splitByLanguage } from '../course-language'
import { messagesFor } from '@/i18n/messages'

describe('courseScreen (the language of a course screen)', () => {
  it('speaks the course language, whatever the interface is', () => {
    expect(courseScreen('en', 'pt').locale).toBe('pt')
    expect(courseScreen('pt', 'en').locale).toBe('en')
    expect(courseScreen('es', 'pt').locale).toBe('pt')
  })

  it('brings the texts of the course language, not the interface ones', () => {
    // The bug in production: "Start lesson" next to Portuguese lesson titles.
    const screen = courseScreen('en', 'pt')
    expect(screen.t.openings.track.startLesson).toBe(messagesFor('pt').openings.track.startLesson)
    expect(screen.t.openings.track.against).toBe('Contra')
  })

  it('warns, in the interface language, when the course is in another one', () => {
    expect(courseScreen('en', 'pt').notice).toBe('This course is in Portuguese')
    expect(courseScreen('pt', 'en').notice).toBe('Este curso é em inglês')
    expect(courseScreen('es', 'pt').notice).toBe('Este curso es en portugués')
  })

  it('says nothing when the course is in the interface language', () => {
    expect(courseScreen('pt', 'pt').notice).toBeNull()
    expect(courseScreen('en', 'en').notice).toBeNull()
  })
})

const course = (id: string, language: 'pt' | 'en' | 'es') => ({ id, language })

describe('splitByLanguage (gallery and profile)', () => {
  it('keeps the courses of the interface apart from the others, each group in its order', () => {
    const items = [course('a', 'en'), course('b', 'pt'), course('c', 'es'), course('d', 'pt')]
    expect(splitByLanguage(items, 'pt')).toEqual({
      own: [course('b', 'pt'), course('d', 'pt')],
      others: [course('a', 'en'), course('c', 'es')],
    })
  })

  it('leaves the others empty when every course is in the interface language', () => {
    expect(splitByLanguage([course('a', 'en')], 'en')).toEqual({ own: [course('a', 'en')], others: [] })
  })

  it('may have nothing of its own: an English visitor in a Portuguese-only catalog', () => {
    expect(splitByLanguage([course('a', 'pt')], 'en')).toEqual({ own: [], others: [course('a', 'pt')] })
  })
})

describe('groupByLanguage', () => {
  it('groups the other courses by language, in the order the languages first appear', () => {
    const items = [course('a', 'en'), course('b', 'es'), course('c', 'en')]
    expect(groupByLanguage(items)).toEqual([
      { language: 'en', items: [course('a', 'en'), course('c', 'en')] },
      { language: 'es', items: [course('b', 'es')] },
    ])
  })

  it('is empty without courses', () => {
    expect(groupByLanguage([])).toEqual([])
  })
})
