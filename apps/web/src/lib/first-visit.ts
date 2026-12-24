// A first visit: the landing's main button opens the first lesson of a book as a guest, and that
// lesson starts guided (the student plays the line's moves along an arrow, see GameStore). The
// mark travels in the address, so it needs no storage and a shared lesson link stays ordinary.

import { byTutorialSequence, canOpenLesson, type CourseAccessView, type Language } from '@chess-openings/domain'

export const FIRST_LESSON_PARAM = 'primeira'

// The book the landing's main button opens, by language: a path slug (or a course slug). A
// language without one (Spanish has no course yet) falls back to the first open course.
export const ENTRY_COURSE: Partial<Record<Language, string>> = {
  pt: 'abertura-do-bispo-equilibrado',
  en: 'caro-kann-exchange-variation-balanced',
}

interface OrderedLesson {
  id: string
  order: number
}

export interface EntryCatalogCourse {
  slug: string
  language: Language
  isTutorial: boolean
  lessons: readonly OrderedLesson[]
  paths: readonly { slug: string; lessons: readonly OrderedLesson[] }[]
  access: CourseAccessView
}

const firstOf = (lessons: readonly OrderedLesson[]) => [...lessons].sort((a, b) => a.order - b.order)[0]

// The first lesson of these lessons, if a visitor may open it (a free course, or the free sample).
export function openFirstLesson(course: EntryCatalogCourse, lessons: readonly OrderedLesson[]): string | undefined {
  const first = firstOf(lessons)
  if (!first) return undefined
  const open = canOpenLesson({
    status: course.access.status,
    accessMode: course.access.mode,
    freeLessonCount: course.access.freeLessonCount,
    lessons,
    lessonId: first.id,
    hasAccess: course.access.granted,
  })
  return open ? `/lessons/${first.id}` : undefined
}

// The lesson the main button opens: the language's entry course; when it is missing or closed to
// a visitor, the first course that opens, in the visitor's language first. Never the tutorial.
export function entryLessonPath(catalog: readonly EntryCatalogCourse[], locale: Language): string | undefined {
  const courses = catalog.filter((course) => !course.isTutorial)
  const wanted = ENTRY_COURSE[locale]
  if (wanted) {
    for (const course of courses) {
      const lessons = course.slug === wanted ? course.lessons : course.paths.find((path) => path.slug === wanted)?.lessons
      const path = lessons && openFirstLesson(course, lessons)
      if (path) return path
    }
  }
  const ordered = [...courses.filter((c) => c.language === locale), ...courses.filter((c) => c.language !== locale)]
  for (const course of ordered) {
    const path = openFirstLesson(course, course.lessons)
    if (path) return path
  }
  return undefined
}

// The course of the landing's lesson (the Bishop's Opening, the Portuguese entry course): the
// lesson after the first, where the landing's closing leads, when the course exists in the
// visitor's language and a visitor may open that lesson. Otherwise undefined: the landing then
// leads to its main button's lesson instead.
export const DEMO_COURSE = ENTRY_COURSE.pt

export function demoCourseNextLesson(catalog: readonly EntryCatalogCourse[], locale: Language): string | undefined {
  for (const course of catalog) {
    if (course.isTutorial || course.language !== locale) continue
    const lessons = course.slug === DEMO_COURSE ? course.lessons : course.paths.find((path) => path.slug === DEMO_COURSE)?.lessons
    if (!lessons?.length) continue
    const ordered = [...lessons].sort((a, b) => a.order - b.order)
    const next = ordered[1] ?? ordered[0]
    const open = canOpenLesson({
      status: course.access.status,
      accessMode: course.access.mode,
      freeLessonCount: course.access.freeLessonCount,
      lessons,
      lessonId: next.id,
      hasAccess: course.access.granted,
    })
    if (open) return `/lessons/${next.id}`
  }
  return undefined
}

// The tutorial for someone who never played: the first of the sequence (how the pieces move)
// in the visitor's language, else any.
export function tutorialPath(catalog: readonly EntryCatalogCourse[], locale: Language): string | undefined {
  const tutorials = catalog.filter((course) => course.isTutorial).sort(byTutorialSequence)
  return firstLessonPath(tutorials.find((course) => course.language === locale) ?? tutorials[0] ?? null)
}

export function firstLessonPath(course: { lessons: readonly { id: string; order: number }[] } | null): string | undefined {
  const first = course ? [...course.lessons].sort((a, b) => a.order - b.order)[0] : undefined
  return first ? `/lessons/${first.id}` : undefined
}

// Added after the destination passed safeNextPath, which accepts no query by design.
export function guidedPath(path: string): string {
  return path.startsWith('/lessons/') ? `${path}?${FIRST_LESSON_PARAM}=1` : path
}

// A requested exercise is a review or a card: recall from memory, never guided.
export function isGuidedVisit(search: { [FIRST_LESSON_PARAM]?: string; exercise?: string }): boolean {
  return search[FIRST_LESSON_PARAM] === '1' && !search.exercise
}
