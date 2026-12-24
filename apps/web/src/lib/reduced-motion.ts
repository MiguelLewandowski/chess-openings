// Whether the reader asked the system for less movement. Read when the movement, or the
// board that makes it, is set up; the server cannot know and answers no.
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
