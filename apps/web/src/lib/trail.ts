// The beginner's trail on the web side: where each step's button leads, and the marks that make
// a lesson, a training or a game opened from the trail lead back to it when done.

import { trailNextFrom, type TrailOptions, type TrailPhaseView, type TrailProgress, type TrailStepTarget } from '@chess-openings/domain'

export const TRAIL_PATH = '/trilha'
// On the trail: another phase than the current one, opened by its name.
export const TRAIL_PHASE_PARAM = 'fase'
export const trailPhasePath = (key: string): string => `${TRAIL_PATH}?${TRAIL_PHASE_PARAM}=${encodeURIComponent(key)}`

// The phase on the page: the one asked for, else the current one (the last, once all are closed).
export function shownPhase(trail: TrailProgress, asked: string | undefined): TrailPhaseView {
  const find = (key: string | undefined) => trail.phases.find((p) => p.key === key)
  return find(asked) ?? find(trail.next?.phase) ?? trail.phases[trail.phases.length - 1]
}
// On a lesson: its end screen offers "back to the trail" instead of the next lesson.
export const TRAIL_PARAM = 'trilha'
// The coordinate drill: on the trail, a short introduction and five squares; else the full drill.
export const COORDINATES_PATH = '/treino/coordenadas'
// On the training pages: the way back goes to the trail.
export const FROM_TRAIL = 'de=trilha'

export function stepHref(to: TrailStepTarget): string {
  switch (to.kind) {
    case 'lesson':
      return to.lessonId ? `/lessons/${to.lessonId}?${TRAIL_PARAM}=1` : '/openings'
    case 'puzzles':
      return `/treino/jogar?modo=tema&tema=${encodeURIComponent(to.theme)}&${FROM_TRAIL}`
    case 'coordinates':
      return `${COORDINATES_PATH}?${FROM_TRAIL}`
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
  return trailFollowHref(trail.next)
}

export function trailFollowHref(next: TrailProgress['next']): string {
  return next ? stepHref(next.to) : TRAIL_PATH
}

// "Next step" before the end screen has read the trail again: this address reads it on the click
// and goes straight to the step (see app/(app)/trilha/seguir).
export const TRAIL_FOLLOW_PATH = '/trilha/seguir'
// On the follow address: the step the screen worked on, so the way on starts from it.
export const TRAIL_FROM_PARAM = 'passo'

export function trailFollowPath(fromStep: string | null): string {
  return fromStep ? `${TRAIL_FOLLOW_PATH}?${TRAIL_FROM_PARAM}=${encodeURIComponent(fromStep)}` : TRAIL_FOLLOW_PATH
}

// Where the follow address leads, from the trail read on the click and the step worked on.
export function trailFollowTarget(trail: TrailProgress, fromStep: string | null): string {
  return trailFollowHref(trailNextFrom(trail, fromStep))
}

// What this student answered about the rules, on any screen that asks.
export interface TrailAnswers {
  // "I already know how the pieces move", on the first visit: off to the library.
  knowsMoves: boolean
  // The same answer given on the trail: they stay on it, past the rules.
  skippedRules: boolean
}

// The answer given on this browser, or on any other: the account keeps it (absent in an older API).
function answersOf(trail: TrailProgress | null, { knowsMoves, skippedRules }: TrailAnswers): TrailAnswers {
  return { knowsMoves: knowsMoves || trail?.knowsMoves === 'library', skippedRules: skippedRules || trail?.knowsMoves === 'trail' }
}

// Whether the trail is this student's way on. An account has one next step, and Today, the trail,
// the library's desk and the end of a lesson all point to it: the trail's for a beginner, the
// notebooks' for whoever studies an opening or went to choose one.
export function followsTrail(trail: TrailProgress | null, answers: TrailAnswers): trail is TrailProgress {
  const { knowsMoves, skippedRules } = answersOf(trail, answers)
  return trail !== null && trail.next !== null && !trail.studiesOpenings && (skippedRules || !knowsMoves)
}

// What the dashboard shows of the trail: its next step for a beginner on it; the one question on a
// first visit; nothing for everyone else, who finds the trail in the menu.
export function dashboardTrailEntry({ firstVisit, trail, ...browser }: TrailAnswers & { firstVisit: boolean; trail: TrailProgress | null }): 'question' | 'card' | 'none' {
  const answers = answersOf(trail, browser)
  if (followsTrail(trail, answers) && (trail.started || answers.skippedRules)) return 'card'
  return firstVisit && !answers.knowsMoves ? 'question' : 'none'
}

// The landing's "start from zero": the first lesson, marked as a trail step. Added after
// safeNextPath, which accepts no query by design.
export function trailLessonPath(path: string): string {
  return path.startsWith('/lessons/') ? `${path}?${TRAIL_PARAM}=1` : path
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

// "I already know how the pieces move", answered on the dashboard: kept so the question and the
// trail card stay away. The value is the student's id, so another account on the same browser is
// still asked. The trail itself stays a click away in the library.
export const KNOWS_MOVES_COOKIE = 'trail-knows-moves'
const ONE_YEAR = 365 * 24 * 60 * 60

export function knowsMovesCookie(userId: string): string {
  return `${KNOWS_MOVES_COOKIE}=${encodeURIComponent(userId)}; path=/; max-age=${ONE_YEAR}; samesite=lax`
}

// The same answer given on the trail itself: the way on then starts past the rules. Also kept per
// student, for a year.
export const SKIP_RULES_COOKIE = 'trail-skip-rules'

export function skipRulesCookie(userId: string): string {
  return `${SKIP_RULES_COOKIE}=${encodeURIComponent(userId)}; path=/; max-age=${ONE_YEAR}; samesite=lax`
}

type CookieJar = { get(name: string): { value: string } | undefined }

export function trailAnswers(cookies: CookieJar, userId: string): TrailAnswers {
  const answered = (name: string) => knowsTheMoves(cookies.get(name)?.value, userId)
  return { knowsMoves: answered(KNOWS_MOVES_COOKIE), skippedRules: answered(SKIP_RULES_COOKIE) }
}

// The trail as this student set it: either answer starts it past the rules (the API's skip=rules).
export function trailOptions(cookies: CookieJar, userId: string): { skipRules: boolean } {
  const { knowsMoves, skippedRules } = trailAnswers(cookies, userId)
  return { skipRules: knowsMoves || skippedRules }
}

// What picks the student's next lesson, for `progress.profile`: whoever answered that they already
// know how the pieces move is offered an opening, and the reader's language comes first.
export function deskOptions<L>(cookies: CookieJar, userId: string, locale: L): { skipRules: boolean; locale: L } {
  return { skipRules: knowsTheMoves(cookies.get(KNOWS_MOVES_COOKIE)?.value, userId), locale }
}

export function knowsTheMoves(raw: string | null | undefined, userId: string): boolean {
  if (!raw) return false
  try {
    return decodeURIComponent(raw) === userId
  } catch {
    return false
  }
}

// The main button at the end of a lesson or a game opened by the trail. Until the work is saved
// the next step reads on the click; if saving failed, the "next" step would still be this one,
// so the way on is the trail itself.
export function trailEndAction(save: 'saving' | 'saved' | 'failed'): 'next' | 'see-trail' {
  return save === 'failed' ? 'see-trail' : 'next'
}

// Reads of the trail can come back out of order (two puzzles answered in a row): each request
// asks whether it is still the latest before its answer is shown.
export function latestOnly(): { start: () => () => boolean } {
  let current = 0
  return {
    start: () => {
      const id = ++current
      return () => id === current
    },
  }
}
