import { describe, expect, it } from 'vitest'
import { STYLE_ARCHETYPES, type Language } from '@chess-openings/domain'
import { quizBook } from '../quiz-book'

const course = (slug: string, language: Language = 'pt', over: object = {}) => ({
  slug,
  language,
  isTutorial: false,
  lessons: [
    { id: `${slug}-2`, order: 2 },
    { id: `${slug}-1`, order: 1 },
  ],
  paths: [] as { slug: string; lessons: { id: string; order: number }[] }[],
  access: { status: 'PUBLISHED' as const, mode: 'FREE' as const, freeLessonCount: 2, granted: false },
  ...over,
})

const CATALOG = [
  course('abertura-do-bispo'),
  course('sistema-londres'),
  course('defesa-francesa'),
  course('finais-que-todo-mundo-deveria-conhecer'),
  course('caro-kann-exchange-variation', 'en', { paths: [{ slug: 'caro-kann-exchange-variation-balanced', lessons: [] }] }),
]

describe('quizBook', () => {
  it('gives each style its own book, open at the first lesson', () => {
    const picks = STYLE_ARCHETYPES.map((style) => quizBook(CATALOG, style, 'pt'))

    expect(new Set(picks.map((pick) => pick?.course.slug)).size).toBe(4)
    expect(picks.every((pick) => pick?.reason === 'style')).toBe(true)
    expect(quizBook(CATALOG, 'Solid', 'pt')?.lesson).toBe('/lessons/defesa-francesa-1')
  })

  it('hands an English reader the English book, and says it is for the language', () => {
    expect(quizBook(CATALOG, 'Solid', 'en')).toMatchObject({ course: { slug: 'caro-kann-exchange-variation' }, reason: 'language' })
  })

  it('without a book in the language (Spanish), keeps the one of the style', () => {
    expect(quizBook(CATALOG, 'Universal', 'es')).toMatchObject({ course: { slug: 'finais-que-todo-mundo-deveria-conhecer', language: 'pt' }, reason: 'style' })
  })

  it('names no book when it left the shelf (or the API is down)', () => {
    expect(quizBook([], 'Solid', 'pt')).toBeNull()
  })
})
