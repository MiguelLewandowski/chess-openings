import { lessonTrack, type Language, type OpeningSummary } from '@chess-openings/domain'
import { courseIndex, type IndexGroup } from './course-index'
import { paywalledLessonIds } from './course-access'
import { openFirstLesson } from './first-visit'

export interface PublicCourse {
  // The course's own address: a path of a family belongs to the family's page.
  slug: string
  language: Language
  index: IndexGroup[]
  lessons: number
  // How many of them only open with the whole course.
  closed: number
  // Where the first lesson opens; undefined when a visitor cannot open it.
  firstLesson: string | undefined
  // Which one it is, its number and its name, for the button.
  first: { id: string; number: number; label: string } | undefined
  // What an opening is, offered beside the button to who is starting out.
  welcome: { id: string; number: number } | undefined
}

// Straight from the catalog, the one query of what is on the shelf: a course that is not there (a
// draft) is not here either, nor in the sitemap.
export function publicCourse(catalog: readonly OpeningSummary[], slug: string): PublicCourse | null {
  const course = catalog.find((each) => each.slug === slug || each.paths.some((path) => path.slug === slug))
  if (!course) return null
  const { name, lessons } = course.slug === slug ? course : (course.paths.find((path) => path.slug === slug) ?? course)
  const paywalled = paywalledLessonIds({ access: course.access, lessons })
  const index = courseIndex({
    branches: lessonTrack(lessons, []).branches,
    nextLessonId: null,
    paywalled,
    openingName: name,
    tutorial: course.isTutorial,
    replies: course.replies,
  })
  const rows = index.flatMap((group) => group.rows).sort((a, b) => a.number - b.number)
  const first = rows.find((row) => !row.optional && row.state !== 'paywalled') ?? rows[0]
  const welcome = rows.find((row) => row.optional && row !== first && row.state !== 'paywalled')
  return {
    slug: course.slug,
    language: course.language,
    index,
    lessons: lessons.length,
    closed: paywalled.size,
    firstLesson: openFirstLesson(course, lessons),
    first: first && { id: first.id, number: first.number, label: first.label },
    welcome: welcome && { id: welcome.id, number: welcome.number },
  }
}
