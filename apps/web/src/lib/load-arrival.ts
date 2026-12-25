import { cache } from 'react'
import type { AccessCodeStatus } from '@chess-openings/domain'
import { apiClient } from '@/lib/api-client'
import { arrivalOf, findArrivalCourse, type Arrival, type ArrivalCourse } from '@/lib/arrival'
import { bookCover, shelfCover } from '@/lib/bookshelf'
import type { CourseCover } from '@/lib/course-cover'

export interface ArrivalBook extends ArrivalCourse {
  cover: CourseCover | null
  // Where the first lesson starts: a set-up position marks an endgame book.
  startFen: string | null
}

export interface LoadedArrival {
  kind: Arrival['kind']
  // null when the course does not exist (`missing`), or the API could not say.
  book: ArrivalBook | null
  missing: boolean
  // Only for a code: 'invalid' when no such code exists; null when the API could not say.
  code: AccessCodeStatus | 'invalid' | null
}

async function openBook(target: { slug: string } | { lessonId: string }): Promise<ArrivalBook | null> {
  const [catalog, covers] = await Promise.all([apiClient.openings.findAll(), apiClient.openings.covers().catch(() => [])])
  const course = findArrivalCourse(catalog, target)
  if (!course) return null
  const line = covers.find((cover) => cover.openingId === course.id)
  return { ...course, cover: bookCover(course, shelfCover(line, course.language)), startFen: line?.initialFen ?? null }
}

// By slug, for the preview image. Throws when the API fails, unlike loadArrival.
export const loadBook = (slug: string) => openBook({ slug })

// Naming the course is a courtesy: without the API the sign-in page is just the plain one.
// cache(): the page and its metadata ask for the same thing, and a code lookup is rate limited.
export const loadArrival = cache(async (path: string): Promise<LoadedArrival | null> => {
  const arrival = arrivalOf(path)
  if (!arrival) return null
  try {
    if (arrival.kind === 'code') {
      const found = arrival.code ? await apiClient.access.preview(arrival.code) : null
      if (!found) return { kind: 'code', book: null, missing: true, code: 'invalid' }
      // The panel says "your code opens" over the book: not over one it no longer does.
      const book = found.status === 'refunded' ? null : await openBook({ slug: found.course })
      return { kind: 'code', book, missing: false, code: found.status }
    }
    const book = await openBook(arrival.kind === 'course' ? { slug: arrival.slug } : { lessonId: arrival.id })
    return { kind: arrival.kind, book, missing: book === null, code: null }
  } catch {
    return { kind: arrival.kind, book: null, missing: false, code: null }
  }
})
