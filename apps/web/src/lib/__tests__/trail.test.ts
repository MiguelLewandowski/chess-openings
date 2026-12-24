import { describe, expect, it } from 'vitest'
import { beginnerTrailProgress, emptyTrailFacts } from '@chess-openings/domain'
import {
  KNOWS_MOVES_COOKIE,
  TRAIL_PARAM,
  isTrailVisit,
  knowsMovesCookie,
  knowsTheMoves,
  phaseNumber,
  shownPhase,
  trailPhasePath,
  dashboardTrailEntry,
  followsTrail,
  stepHref,
  trailLessonPath,
  trailNextHref,
  trailFollowHref,
  trailFollowPath,
  trailFollowTarget,
  SKIP_RULES_COOKIE,
  skipRulesCookie,
  trailOptions,
  latestOnly,
  trailEndAction,
} from '@/lib/trail'

describe('stepHref', () => {
  it('opens a lesson marked as a trail step, so its end leads back to the trail', () => {
    expect(stepHref({ kind: 'lesson', lessonId: 'abc' })).toBe(`/lessons/abc?${TRAIL_PARAM}=1`)
  })

  it('sends a lesson of a course not in the library to the library', () => {
    expect(stepHref({ kind: 'lesson', lessonId: null })).toBe('/openings')
  })

  it('opens the training of the theme, the safety drill, the own mistakes and the bot, each marked', () => {
    expect(stepHref({ kind: 'puzzles', theme: 'fork' })).toBe('/treino/jogar?modo=tema&tema=fork&de=trilha')
    expect(stepHref({ kind: 'safety' })).toBe('/treino/seguranca?de=trilha')
    expect(stepHref({ kind: 'coordinates' })).toBe('/treino/coordenadas?de=trilha')
    expect(stepHref({ kind: 'mistakes' })).toBe('/treino/erros?de=trilha')
    expect(stepHref({ kind: 'bot', level: 'l400' })).toBe('/play?level=l400&from=%2Ftrilha')
    expect(stepHref({ kind: 'library' })).toBe('/openings')
  })
})

describe('trailNextHref', () => {
  it('leads a newcomer to the first lesson, and to the trail itself once it is complete', () => {
    const facts = { ...emptyTrailFacts(), lessons: [{ course: 'primeiros-passos-como-as-pecas-se-movem', order: 1, id: 'p1', completed: false }] }
    expect(trailNextHref(beginnerTrailProgress(facts))).toBe(`/lessons/p1?${TRAIL_PARAM}=1`)
    expect(trailNextHref({ phases: [], next: null, pawn: 8, doneSteps: 1, totalSteps: 1, started: true, studiesOpenings: false, knowsMoves: null })).toBe('/trilha')
  })
})

describe('trailLessonPath', () => {
  it('marks the first lesson of the landing as a trail step', () => {
    expect(trailLessonPath('/lessons/a')).toBe(`/lessons/a?${TRAIL_PARAM}=1`)
    expect(trailLessonPath('/painel')).toBe('/painel')
  })
})

describe('isTrailVisit', () => {
  it('reads the mark, but not on a review (a requested exercise)', () => {
    expect(isTrailVisit({ [TRAIL_PARAM]: '1' })).toBe(true)
    expect(isTrailVisit({ [TRAIL_PARAM]: '1', exercise: 'x' })).toBe(false)
    expect(isTrailVisit({})).toBe(false)
  })
})

describe('phaseNumber', () => {
  it('counts the phases from zero, as the report names them', () => {
    const trail = beginnerTrailProgress(emptyTrailFacts())
    expect(phaseNumber(trail, 'rules')).toBe(0)
    expect(phaseNumber(trail, 'close-door')).toBe(4)
  })
})

describe('the "I already know how the pieces move" answer', () => {
  it('is kept for a year in a cookie of this student', () => {
    expect(knowsMovesCookie('u1')).toBe(`${KNOWS_MOVES_COOKIE}=u1; path=/; max-age=31536000; samesite=lax`)
  })

  it('is read back only for the student who answered, so another account on the browser is still asked', () => {
    expect(knowsTheMoves('u1', 'u1')).toBe(true)
    expect(knowsTheMoves('u1', 'u2')).toBe(false)
    expect(knowsTheMoves(undefined, 'u1')).toBe(false)
  })
})

describe('dashboardTrailEntry', () => {
  const fresh = beginnerTrailProgress(emptyTrailFacts())
  const started = { ...fresh, started: true }

  const nobody = { knowsMoves: false, skippedRules: false }

  it('asks the one question on a first visit, and shows the next step to someone on the trail', () => {
    expect(dashboardTrailEntry({ ...nobody, firstVisit: true, trail: fresh })).toBe('question')
    expect(dashboardTrailEntry({ ...nobody, firstVisit: false, trail: started })).toBe('card')
  })

  it('shows nothing to everyone else: "I already know", no trail read, trail finished', () => {
    expect(dashboardTrailEntry({ ...nobody, knowsMoves: true, firstVisit: true, trail: started })).toBe('none')
    expect(dashboardTrailEntry({ ...nobody, firstVisit: false, trail: fresh })).toBe('none')
    expect(dashboardTrailEntry({ ...nobody, firstVisit: false, trail: null })).toBe('none')
    expect(dashboardTrailEntry({ ...nobody, firstVisit: false, trail: { ...started, next: null } })).toBe('none')
  })

  it('does not ask again who gave the answer on the trail: their next step is there, past the rules', () => {
    const past = beginnerTrailProgress(emptyTrailFacts(), undefined, { skipRules: true })
    expect(dashboardTrailEntry({ knowsMoves: false, skippedRules: true, firstVisit: true, trail: past })).toBe('card')
    expect(past.next?.phase).toBe('no-blunders')
  })
})

describe('followsTrail (one next step for the whole account)', () => {
  const beginner = beginnerTrailProgress({ ...emptyTrailFacts(), coordinateRounds: 1 })
  const answers = { knowsMoves: false, skippedRules: false }

  it('is the trail for a beginner, from the first visit until it is finished', () => {
    expect(followsTrail(beginnerTrailProgress(emptyTrailFacts()), answers)).toBe(true)
    expect(followsTrail(beginner, answers)).toBe(true)
    expect(followsTrail({ ...beginner, next: null }, answers)).toBe(false)
    expect(followsTrail(null, answers)).toBe(false)
  })

  it('is the notebook for whoever studies an opening, even with the rules begun', () => {
    const opening = beginnerTrailProgress({ ...emptyTrailFacts(), coordinateRounds: 1, openingLessonsDone: 1 })
    expect(followsTrail(opening, answers)).toBe(false)
    expect(followsTrail(opening, { ...answers, skippedRules: true })).toBe(false)
  })

  it('takes the answer kept in the account, given on another device', () => {
    const past = (knowsMoves: 'library' | 'trail') => beginnerTrailProgress(emptyTrailFacts(), undefined, { knowsMoves })
    expect(followsTrail(past('library'), answers)).toBe(false)
    expect(followsTrail(past('trail'), answers)).toBe(true)
    expect(dashboardTrailEntry({ ...answers, firstVisit: true, trail: past('library') })).toBe('none')
    expect(dashboardTrailEntry({ ...answers, firstVisit: true, trail: past('trail') })).toBe('card')
  })

  it('leaves the trail with "I already know" on the first visit, and keeps it when answered on the trail', () => {
    expect(followsTrail(beginner, { ...answers, knowsMoves: true })).toBe(false)
    expect(followsTrail(beginner, { knowsMoves: true, skippedRules: true })).toBe(true)
  })
})

describe('trailFollowHref', () => {
  it('leads to the next step, or to the trail page when nothing is left', () => {
    const facts = { ...emptyTrailFacts(), lessons: [{ course: 'primeiros-passos-como-as-pecas-se-movem', order: 1, id: 'p1', completed: false }] }
    expect(trailFollowHref(beginnerTrailProgress(facts).next)).toBe(`/lessons/p1?${TRAIL_PARAM}=1`)
    expect(trailFollowHref(null)).toBe('/trilha')
  })
})

// "Next step" clicked while the lesson is still being saved: the address carries the step the
// lesson belongs to, so the follow route leads on from it and not back to an earlier one.
describe('trailFollowPath / trailFollowTarget (the way on read on the click)', () => {
  const pp = 'primeiros-passos-como-as-pecas-se-movem'
  const trailWith = (done: number[]) =>
    beginnerTrailProgress({ ...emptyTrailFacts(), coordinateRounds: 1, lessons: Array.from({ length: 10 }, (_, i) => ({ course: pp, order: i + 1, id: `p${i + 1}`, completed: done.includes(i + 1) })) })

  it('names the step in the address, and leaves it out when there is none', () => {
    expect(trailFollowPath('special-moves')).toBe('/trilha/seguir?passo=special-moves')
    expect(trailFollowPath(null)).toBe('/trilha/seguir')
  })

  it('leads on from that step: lesson 7 done with lesson 3 pending goes to lesson 8, not 3', () => {
    const after = trailWith([1, 2, 7])
    expect(trailFollowTarget(after, 'special-moves')).toBe(`/lessons/p8?${TRAIL_PARAM}=1`)
    expect(trailFollowTarget(after, null)).toBe(`/lessons/p3?${TRAIL_PARAM}=1`)
  })
})

describe('skipping the rules ("Pular para a fase 1")', () => {
  it('is kept in a cookie of this student and read back as the trail option', () => {
    expect(skipRulesCookie('u1')).toBe(`${SKIP_RULES_COOKIE}=u1; path=/; max-age=31536000; samesite=lax`)
    const jar = (value?: string) => ({ get: (name: string) => (name === SKIP_RULES_COOKIE && value ? { value } : undefined) })
    expect(trailOptions(jar('u1'), 'u1')).toEqual({ skipRules: true })
    expect(trailOptions(jar('u1'), 'u2')).toEqual({ skipRules: false })
    expect(trailOptions(jar(), 'u1')).toEqual({ skipRules: false })
  })

  it('starts past the rules too for whoever answered on the first visit: the question is asked once', () => {
    expect(trailOptions({ get: (name) => (name === KNOWS_MOVES_COOKIE ? { value: 'u1' } : undefined) }, 'u1')).toEqual({ skipRules: true })
  })
})

describe('trailEndAction (the main button at the end of a lesson or game opened by the trail)', () => {
  it('leads to the next step once the work is saved or while it is being saved', () => {
    expect(trailEndAction('saved')).toBe('next')
    expect(trailEndAction('saving')).toBe('next')
  })

  it('goes back to the trail when saving failed: the next step would still be this one', () => {
    expect(trailEndAction('failed')).toBe('see-trail')
  })
})

describe('latestOnly (answers of the trail read out of order)', () => {
  it('keeps only the answer of the last request, whatever order they arrive in', () => {
    const latest = latestOnly()
    const first = latest.start()
    const second = latest.start()
    expect(second()).toBe(true)
    expect(first()).toBe(false)
    const third = latest.start()
    expect(second()).toBe(false)
    expect(third()).toBe(true)
  })
})

describe('the phase on the trail page', () => {
  const trail = beginnerTrailProgress(emptyTrailFacts())

  it('is the current one, or the one asked for by its address', () => {
    expect(shownPhase(trail, undefined).key).toBe('rules')
    const asked = new URL(trailPhasePath('close-door'), 'https://x').searchParams.get('fase')
    expect(shownPhase(trail, asked ?? undefined).key).toBe('close-door')
    expect(shownPhase(trail, 'made-up').key).toBe('rules')
  })

  it('is the last one once the trail is closed', () => {
    expect(shownPhase({ ...trail, next: null }, undefined).key).toBe('close-door')
  })
})
