// The beginner's trail on the web side: where each step's button leads, and the marks that make
// a lesson, a training or a game opened from the trail lead back to it when done.

import type { TrailProgress, TrailStepTarget } from '@chess-openings/domain'
import { FIRST_LESSON_PARAM } from './first-visit'

export const TRAIL_PATH = '/trilha'
// On a lesson: its end screen offers "back to the trail" instead of the next lesson.
export const TRAIL_PARAM = 'trilha'
// On the training pages: the way back goes to the trail.
export const FROM_TRAIL = 'de=trilha'

export function stepHref(to: TrailStepTarget): string {
  switch (to.kind) {
    case 'lesson':
      return to.lessonId ? `/lessons/${to.lessonId}?${TRAIL_PARAM}=1` : '/openings'
    case 'puzzles':
      return `/treino/jogar?modo=tema&tema=${encodeURIComponent(to.theme)}&${FROM_TRAIL}`
    case 'safety':
      return `/treino/seguranca?${FROM_TRAIL}`
    case 'mistakes':
      return `/treino/erros?${FROM_TRAIL}`
    case 'bot':
      return `/play?level=${encodeURIComponent(to.level)}&from=${encodeURIComponent(TRAIL_PATH)}`
    case 'library':
      return '/openings'
  }
}

// "Continue the trail": the next step not done; the trail itself once everything is done.
export function trailNextHref(trail: TrailProgress): string {
  return trail.next ? stepHref(trail.next.to) : TRAIL_PATH
}

// The landing's "start from zero": the first lesson, guided as a first visit and marked as a
// trail step. Added after safeNextPath, which accepts no query by design.
export function trailLessonPath(path: string): string {
  return path.startsWith('/lessons/') ? `${path}?${FIRST_LESSON_PARAM}=1&${TRAIL_PARAM}=1` : path
}

// A requested exercise is a review: it keeps its own way on.
export function isTrailVisit(search: { [TRAIL_PARAM]?: string; exercise?: string }): boolean {
  return search[TRAIL_PARAM] === '1' && !search.exercise
}

export function isFromTrail(search: { de?: string }): boolean {
  return search.de === 'trilha'
}

// The report names the phases from 0 (the rules) to 4.
export function phaseNumber(trail: TrailProgress, key: string): number {
  return trail.phases.findIndex((p) => p.key === key)
}
