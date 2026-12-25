import type { Language, StyleArchetype } from '@chess-openings/domain'
import { ENTRY_COURSE, openFirstLesson, type EntryCatalogCourse } from './first-visit'

// The book each result of the style quiz hands over: one per archetype, all of them on the shelf.
// Attack early (the bishop on f7), the same setup every game (the London), the counterpunch from
// a firm chain (the French), and the endgame for the one who plays any position.
export const STYLE_BOOK: Record<StyleArchetype, string> = {
  Aggressive: 'abertura-do-bispo',
  Positional: 'sistema-londres',
  Solid: 'defesa-francesa',
  Universal: 'finais-que-todo-mundo-deveria-conhecer',
}

// The same books in another language, where they exist.
const TRANSLATED: Partial<Record<Language, Record<string, string>>> = {
  en: { 'abertura-do-bispo': 'bishops-opening' },
}

// Why this book: it fits the style, or it is what there is in the reader's language.
export type QuizBookReason = 'style' | 'language'

export interface QuizBookPick<T> {
  course: T
  reason: QuizBookReason
  // The first lesson, when a visitor may open it.
  lesson: string | undefined
}

// A reader of a language without the style's book gets the entry course of that language, or any
// other book in it: a book one can read beats a perfect match one cannot.
export function quizBook<T extends EntryCatalogCourse>(catalog: readonly T[], style: StyleArchetype, locale: Language): QuizBookPick<T> | null {
  const find = (slug: string | undefined) => catalog.find((course) => course.slug === slug)
  const inLanguage = find(TRANSLATED[locale]?.[STYLE_BOOK[style]])
  const wanted = inLanguage ?? find(STYLE_BOOK[style])
  if (wanted && wanted.language === locale) return { course: wanted, reason: 'style', lesson: openFirstLesson(wanted, wanted.lessons) }

  const entry = ENTRY_COURSE[locale]
  const readable = catalog.filter((course) => course.language === locale && !course.isTutorial)
  const own = readable.find((course) => course.slug === entry || course.paths.some((path) => path.slug === entry)) ?? readable[0]
  if (own) return { course: own, reason: 'language', lesson: openFirstLesson(own, own.lessons) }

  return wanted ? { course: wanted, reason: 'style', lesson: openFirstLesson(wanted, wanted.lessons) } : null
}
