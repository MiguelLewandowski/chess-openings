// A first visit: the landing's main button opens the first lesson of a book as a guest, and that
// lesson starts guided (the student plays the line's moves along an arrow, see GameStore). The
// mark travels in the address, so it needs no storage and a shared lesson link stays ordinary.

export const FIRST_LESSON_PARAM = 'primeira'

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
