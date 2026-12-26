// A first visit: the landing's main button opens the first lesson of a book as a guest.

import { byTutorialSequence, canOpenLesson, welcomeLessonId, type CourseAccessView, type Language, type LessonPart } from '@chess-openings/domain'

// The book the landing's main button opens, by language: a path slug (or a course slug). A
// language without one (Spanish has no course yet) falls back to the first open course.
export const ENTRY_COURSE: Partial<Record<Language, string>> = {
  pt: 'abertura-do-bispo-equilibrado',
  en: 'bishops-opening-balanced',
}

interface OrderedLesson {
  id: string
  order: number
  part?: LessonPart
}

export interface EntryCatalogCourse {
  slug: string
  language: Language
  isTutorial: boolean
  lessons: readonly OrderedLesson[]
  paths: readonly { slug: string; lessons: readonly OrderedLesson[] }[]
  access: CourseAccessView
}

// Where these lessons start, if a visitor may open it (a free course, or the free sample): past what an
// opening is, unless that is all the sample has.
export function openFirstLesson(course: EntryCatalogCourse, lessons: readonly OrderedLesson[]): string | undefined {
  const welcome = welcomeLessonId(lessons)
  const ordered = [...lessons].sort((a, b) => a.order - b.order)
  const [first, second] = ordered
  const open = (first?.id === welcome ? [second, first] : [first]).find(
    (lesson) =>
      lesson &&
      canOpenLesson({
        status: course.access.status,
        accessMode: course.access.mode,
        freeLessonCount: course.access.freeLessonCount,
        lessons,
        lessonId: lesson.id,
        hasAccess: course.access.granted,
      }),
  )
  return open && `/lessons/${open.id}`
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

// The course of the landing's lesson (the Bishop's Opening, the entry course): the lesson after
// the first, where the landing's closing leads, when the course exists in the visitor's language
// and a visitor may open that lesson. Otherwise undefined: the landing then leads to its main
// button's lesson instead.
const DEMO_COURSE = ENTRY_COURSE

export function demoCourseNextLesson(catalog: readonly EntryCatalogCourse[], locale: Language): string | undefined {
  const wanted = DEMO_COURSE[locale]
  if (!wanted) return undefined
  for (const course of catalog) {
    if (course.isTutorial || course.language !== locale) continue
    const lessons = course.slug === wanted ? course.lessons : course.paths.find((path) => path.slug === wanted)?.lessons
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
