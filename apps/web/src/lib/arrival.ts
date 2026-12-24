import { normalizeAccessCode, type OpeningSummary } from '@chess-openings/domain'

// What the visitor was opening when the sign-in page met them, read from its `next` (already
// checked by safeNextPath): a course, a lesson, or the code of a course they bought.
export type Arrival =
  | { kind: 'course'; slug: string }
  | { kind: 'lesson'; id: string }
  // null: what came in the link cannot be a code.
  | { kind: 'code'; code: string | null }

const ARRIVAL = /^\/(openings|lessons|resgatar)\/([A-Za-z0-9_-]+)\/?$/

export function arrivalOf(path: string): Arrival | null {
  const [, page, key] = ARRIVAL.exec(path) ?? []
  if (!page) return null
  if (page === 'openings') return { kind: 'course', slug: key }
  if (page === 'lessons') return { kind: 'lesson', id: key }
  return { kind: 'code', code: normalizeAccessCode(key) }
}

// The course as the sign-in page and the link preview name it: only what the public catalog
// already shows (never a lesson's text).
export interface ArrivalCourse {
  // The opening behind the entry, for its cover.
  id: string
  slug: string
  family: string | null
  name: string
  description: string | null
  language: OpeningSummary['language']
  isTutorial: boolean
  lessonCount: number
}

// A slug is a course's, a family's, or that of one path of a family; a lesson belongs to a
// course or to one of its paths.
export function findArrivalCourse(catalog: readonly OpeningSummary[], target: { slug: string } | { lessonId: string }): ArrivalCourse | null {
  const holds = (entry: { slug: string; lessons: readonly { id: string }[] }) =>
    'slug' in target ? entry.slug === target.slug : entry.lessons.some((lesson) => lesson.id === target.lessonId)

  for (const course of catalog) {
    const entry = holds(course) ? course : course.paths.find(holds)
    if (!entry) continue
    return {
      id: entry.id,
      slug: entry.slug,
      family: course.family,
      name: entry.name,
      description: course.description,
      language: course.language,
      isTutorial: course.isTutorial,
      lessonCount: entry.lessons.length,
    }
  }
  return null
}
