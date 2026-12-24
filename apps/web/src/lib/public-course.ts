import { lessonTrack, type Language, type OpeningSummary } from '@chess-openings/domain'
import { courseIndex, type IndexGroup } from './course-index'
import { paywalledLessonIds } from './course-access'
import { openFirstLesson } from './first-visit'

export interface PublicCourse {
  // The course's own address: a path of a family belongs to the family's page.
  slug: string
  language: Language
  index: IndexGroup[]
  // Where the first lesson opens; undefined when a visitor cannot open it.
  firstLesson: string | undefined
}

// Straight from the catalog, the one query of what is on the shelf: a course that is not there (a
// draft) is not here either, nor in the sitemap.
export function publicCourse(catalog: readonly OpeningSummary[], slug: string): PublicCourse | null {
  const course = catalog.find((each) => each.slug === slug || each.paths.some((path) => path.slug === slug))
  if (!course) return null
  const { name, lessons } = course.slug === slug ? course : (course.paths.find((path) => path.slug === slug) ?? course)
  return {
    slug: course.slug,
    language: course.language,
    index: courseIndex({
      branches: lessonTrack(lessons, []).branches,
      nextLessonId: null,
      paywalled: paywalledLessonIds({ access: course.access, lessons }),
      openingName: name,
      tutorial: course.isTutorial,
    }),
    firstLesson: openFirstLesson(course, lessons),
  }
}
