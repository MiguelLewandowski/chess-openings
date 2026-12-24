import { describe, expect, it } from 'vitest'
import { FIRST_STEPS_SLUG, FUNDAMENTALS_SLUG, type CourseAccessView } from '@chess-openings/domain'
import { demoCourseNextLesson, entryLessonPath, firstLessonPath, guidedPath, isGuidedVisit, tutorialPath } from '@/lib/first-visit'

const course = (lessons: { id: string; order: number }[]) => ({ lessons })

describe('firstLessonPath', () => {
  it('opens the course lesson with the lowest order', () => {
    expect(firstLessonPath(course([{ id: 'b', order: 2 }, { id: 'a', order: 1 }]))).toBe('/lessons/a')
  })

  it('has nowhere to go without a course or without lessons', () => {
    expect(firstLessonPath(null)).toBeUndefined()
    expect(firstLessonPath(course([]))).toBeUndefined()
  })
})

describe('guidedPath', () => {
  it('marks a lesson as the first one of a first visit', () => {
    expect(guidedPath('/lessons/a')).toBe('/lessons/a?primeira=1')
  })

  it('leaves any other page as it is', () => {
    expect(guidedPath('/painel')).toBe('/painel')
    expect(guidedPath('/openings/abertura-do-bispo')).toBe('/openings/abertura-do-bispo')
  })
})

describe('isGuidedVisit', () => {
  it('guides the lesson the landing opened', () => {
    expect(isGuidedVisit({ primeira: '1' })).toBe(true)
  })

  it('does not guide an ordinary visit', () => {
    expect(isGuidedVisit({})).toBe(false)
    expect(isGuidedVisit({ primeira: 'sim' })).toBe(false)
  })

  it('never guides a review or a card, which are recall', () => {
    expect(isGuidedVisit({ primeira: '1', exercise: 'ex1' })).toBe(false)
  })
})

type Access = CourseAccessView
const FREE: Access = { status: 'PUBLISHED', mode: 'FREE', freeLessonCount: 0, granted: false }
const LOCKED: Access = { status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 0, granted: false }
const lessons = (prefix: string) => [{ id: `${prefix}2`, order: 2 }, { id: `${prefix}1`, order: 1 }]
const entry = (slug: string, language: 'pt' | 'en' | 'es', access: Access = FREE, paths: { slug: string; prefix: string }[] = []) => ({
  slug,
  language,
  isTutorial: false,
  lessons: lessons(slug),
  paths: paths.map((p) => ({ slug: p.slug, lessons: lessons(p.prefix) })),
  access,
})

describe('entryLessonPath', () => {
  it('opens the chosen entry course of the language, found among the paths of its family', () => {
    const catalog = [
      entry('caro-kann-variante-das-trocas', 'pt'),
      entry('abertura-do-bispo', 'pt', FREE, [{ slug: 'abertura-do-bispo-agressivo', prefix: 'ag' }, { slug: 'abertura-do-bispo-equilibrado', prefix: 'eq' }]),
    ]
    expect(entryLessonPath(catalog, 'pt')).toBe('/lessons/eq1')
  })

  it('opens the chosen course of each language', () => {
    const catalog = [entry('caro-kann-variante-das-trocas', 'pt'), entry('caro-kann-exchange-variation', 'en', FREE, [{ slug: 'caro-kann-exchange-variation-balanced', prefix: 'en' }])]
    expect(entryLessonPath(catalog, 'en')).toBe('/lessons/en1')
  })

  it('falls back to the first course a visitor can open when the chosen one is missing', () => {
    const catalog = [entry('defesa-francesa', 'pt', LOCKED), entry('caro-kann-variante-das-trocas', 'pt')]
    expect(entryLessonPath(catalog, 'pt')).toBe('/lessons/caro-kann-variante-das-trocas1')
  })

  it('falls back when the chosen course is locked to a visitor', () => {
    const catalog = [entry('abertura-do-bispo', 'pt', LOCKED, [{ slug: 'abertura-do-bispo-equilibrado', prefix: 'eq' }]), entry('defesa-francesa', 'pt')]
    expect(entryLessonPath(catalog, 'pt')).toBe('/lessons/defesa-francesa1')
  })

  it('counts a paid course whose free sample holds the first lesson as open', () => {
    const catalog = [entry('defesa-francesa', 'pt', { status: 'PUBLISHED', mode: 'PAID', freeLessonCount: 2, granted: false })]
    expect(entryLessonPath(catalog, 'pt')).toBe('/lessons/defesa-francesa1')
  })

  it('takes a course in another language before giving up, and never the tutorial', () => {
    const tutorial = { ...entry('primeiros-passos', 'es'), isTutorial: true }
    const catalog = [tutorial, entry('caro-kann-variante-das-trocas', 'pt')]
    expect(entryLessonPath(catalog, 'es')).toBe('/lessons/caro-kann-variante-das-trocas1')
    expect(entryLessonPath([tutorial], 'es')).toBeUndefined()
  })
})

describe('tutorialPath', () => {
  const tutorial = (slug: string, language: 'pt' | 'en' | 'es') => ({ ...entry(slug, language), isTutorial: true })

  it('opens the tutorial written in the visitor language', () => {
    expect(tutorialPath([tutorial('primeiros-passos', 'pt'), tutorial('first-steps', 'en')], 'en')).toBe('/lessons/first-steps1')
  })

  it('falls back to any tutorial when there is none in the language', () => {
    expect(tutorialPath([entry('defesa-francesa', 'es'), tutorial('primeiros-passos', 'pt')], 'es')).toBe('/lessons/primeiros-passos1')
  })

  it('opens how the pieces move before the fundamentals, though the API sends them by name', () => {
    const catalog = [tutorial(FUNDAMENTALS_SLUG, 'pt'), tutorial(FIRST_STEPS_SLUG, 'pt')]
    expect(tutorialPath(catalog, 'pt')).toBe(`/lessons/${FIRST_STEPS_SLUG}1`)
  })

  it('has nowhere to go without a tutorial', () => {
    expect(tutorialPath([entry('defesa-francesa', 'pt')], 'pt')).toBeUndefined()
  })
})

describe('demoCourseNextLesson', () => {
  const bishop = (language: 'pt' | 'en' | 'es', access: Access = FREE) =>
    entry('abertura-do-bispo', language, access, [{ slug: 'abertura-do-bispo-equilibrado', prefix: 'eq' }])

  it('leads to the second lesson of the Bishop\'s Opening path, in Portuguese', () => {
    const catalog = [entry('caro-kann-exchange-variation-balanced', 'en'), bishop('pt')]
    expect(demoCourseNextLesson(catalog, 'pt')).toBe('/lessons/eq2')
  })

  it('has no lesson in a language without the Bishop\'s Opening (the landing then uses its main button)', () => {
    const catalog = [entry('caro-kann-exchange-variation-balanced', 'en'), bishop('pt')]
    expect(demoCourseNextLesson(catalog, 'en')).toBeUndefined()
    expect(demoCourseNextLesson(catalog, 'es')).toBeUndefined()
  })

  it('has none when a visitor may not open that lesson', () => {
    expect(demoCourseNextLesson([bishop('pt', LOCKED)], 'pt')).toBeUndefined()
  })
})
