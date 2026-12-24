// Who may open which lesson. A course is FREE (everything open, as all demo courses are) or
// PAID: then only the first `freeLessonCount` lessons are open to everyone, and the rest needs
// an access (bought, redeemed with a code, or granted by an admin).
export type AccessMode = 'FREE' | 'PAID'

export const ACCESS_MODES: readonly AccessMode[] = ['FREE', 'PAID']

export const DEFAULT_FREE_LESSON_COUNT = 2

// A DRAFT is not on sale yet: it exists only for whoever holds an access to it.
export type CourseStatus = 'DRAFT' | 'PUBLISHED'

export const COURSE_STATUSES: readonly CourseStatus[] = ['DRAFT', 'PUBLISHED']

// Where an access came from. PURCHASE is reserved for the in-app checkout, not built yet. PREVIEW
// is the draft's secret link: it lasts while the draft and its link do, and is not a sale.
export type AccessSource = 'CODE' | 'ADMIN' | 'PURCHASE' | 'PREVIEW'

// A course is the family (one access covers every path of an opening) or, for an opening
// without paths, its own slug.
export function courseKeyOf(opening: { slug: string; family: string | null }): string {
  return opening.family ?? opening.slug
}

interface OrderedLesson {
  id: string
  order: number
}

export function freeSampleLessonIds(lessons: readonly OrderedLesson[], freeLessonCount: number): string[] {
  return [...lessons]
    .sort((a, b) => a.order - b.order)
    .slice(0, Math.max(0, freeLessonCount))
    .map((lesson) => lesson.id)
}

export interface LessonAccessQuery {
  status: CourseStatus
  accessMode: AccessMode
  freeLessonCount: number
  // Every lesson of the opening, to tell where the free sample ends.
  lessons: readonly OrderedLesson[]
  lessonId: string
  hasAccess: boolean
}

export function canOpenLesson({ status, accessMode, freeLessonCount, lessons, lessonId, hasAccess }: LessonAccessQuery): boolean {
  if (hasAccess) return true
  // A draft has no free sample, whatever its price.
  if (status === 'DRAFT') return false
  if (accessMode === 'FREE') return true
  return freeSampleLessonIds(lessons, freeLessonCount).includes(lessonId)
}
