import { describe, expect, it } from 'vitest'
import type { LessonNote, TrackBranch, TrackLesson } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { courseAction, courseIndex, courseReviews, distinctMoves, notebookNotes, parsePlies, type IndexGroup } from '../course-index'

const lesson = (id: string, title: string, branch: string | null, state: TrackLesson['state'] = 'OPEN', order = Number(id.slice(1))): TrackLesson => ({
  id,
  title,
  branch,
  order,
  state,
})

// The Bishop's Opening as the local database has it: one name repeated across the 2...Cf6 branch
// and a branch of lessons named only by their moves.
const BISHOP: TrackBranch[] = [
  { part: 'LINES', branch: '2...Bc5', lessons: [lesson('l1', '2...Bc5 — Variante Boi', '2...Bc5', 'DONE')] },
  {
    part: 'LINES',
    branch: '2...Cf6',
    lessons: [
      lesson('l3', '2...Cf6 3.d3 Cc6 — Defesa Berlinense', '2...Cf6', 'DONE'),
      lesson('l6', '2...Cf6 3.d3 d5 — Defesa Berlinense', '2...Cf6'),
      lesson('l8', '2...Cf6 3.d3 Bc5 4.Cf3 d6 — Defesa Berlinense', '2...Cf6', 'LOCKED'),
      lesson('l14', 'Armadilha: 2...Cf6 3.d3 Bc5 4.Cf3 Cg4? — o sacrifício em f7', '2...Cf6', 'LOCKED'),
    ],
  },
  {
    part: 'LINES',
    branch: '2...Cc6',
    lessons: [
      lesson('l4', '2...Cc6 3.d3 Bc5', '2...Cc6'),
      lesson('l5', '2...Cc6 3.d3 Cf6 4.Cf3 Bc5', '2...Cc6', 'LOCKED'),
      lesson('l9', '2...Cc6 3.d3 h6', '2...Cc6', 'LOCKED'),
    ],
  },
]

const index = (branches = BISHOP, nextLessonId: string | null = 'l6', paywalled = new Set<string>()) =>
  courseIndex({ branches, nextLessonId, paywalled, openingName: 'Abertura do Bispo', tutorial: false, replies: { '2...Cf6': 35, '2...Bc5': 12 }, back: (id) => (id === 'l1' ? 'volta amanhã' : null) })

const row = (groups: IndexGroup[], id: string) => groups.flatMap((g) => g.rows).find((r) => r.id === id)!

describe('parsePlies / distinctMoves', () => {
  it('reads numbered and bare moves into plies', () => {
    expect(parsePlies('2...Cf6 3.d3 Bc5')).toEqual([
      { number: 2, side: 'black', san: 'Cf6' },
      { number: 3, side: 'white', san: 'd3' },
      { number: 3, side: 'black', san: 'Bc5' },
    ])
  })

  it('refuses text that is not only moves', () => {
    expect(parsePlies('Defesa Berlinense')).toBeNull()
    expect(parsePlies('3.d3 e a ideia')).toBeNull()
  })

  it('drops the common trunk and renumbers what is left', () => {
    expect(distinctMoves(['2...Cc6 3.d3 Bc5', '2...Cc6 3.d3 Cf6 4.Cf3 Bc5', '2...Cc6 3.d3 h6'])).toEqual({
      trunk: '2...Cc6 3.d3',
      rest: ['3...Bc5', '3...Cf6 4.Cf3 Bc5', '3...h6'],
    })
  })

  it('always leaves at least one move to each line', () => {
    expect(distinctMoves(['2.Cf3 d5', '2.Cf3 d5 3.e5'])).toEqual({ trunk: '2.Cf3', rest: ['2...d5', '2...d5 3.e5'] })
  })
})

describe('courseIndex', () => {
  // The board of pawns and the dashboard call it lesson 6: so does the index.
  it('gives each lesson the number it has everywhere, even when a branch skips some', () => {
    expect(index().flatMap((g) => g.rows.map((r) => `${r.number}:${r.id}`))).toEqual(['1:l1', '3:l3', '6:l6', '8:l8', '14:l14', '4:l4', '5:l5', '9:l9'])
  })

  it('lifts a name repeated in a branch to its heading and titles each lesson by what sets it apart', () => {
    const groups = index()
    const berlin = groups[1]
    expect(berlin.name).toBe('Defesa Berlinense')
    expect(berlin.rows.map((r) => [r.title, r.titleIsMoves])).toEqual([
      ['3...Cc6', true],
      ['3...d5', true],
      ['3...Bc5 4.Cf3 d6', true],
      ['O sacrifício em f7', false],
    ])
    expect(row(groups, 'l14')).toMatchObject({ trap: true, moves: null })
  })

  it('names a lesson on its own (for the main button) with the branch name or its whole line', () => {
    const groups = index()
    expect(row(groups, 'l6').label).toBe('Defesa Berlinense, 3...d5')
    expect(row(groups, 'l4').label).toBe('2...Cc6 3.d3 Bc5')
    expect(row(groups, 'l1').label).toBe('Variante Boi')
  })

  it('titles lessons named only by their moves by what follows the trunk', () => {
    const cc6 = index()[2]
    expect(cc6.name).toBeNull()
    expect(cc6.rows.map((r) => r.title)).toEqual(['3...Bc5', '3...Cf6 4.Cf3 Bc5', '3...h6'])
    expect(cc6.rows.every((r) => r.moves === null)).toBe(true)
  })

  it('keeps a unique name as the title, without its moves', () => {
    expect(row(index(), 'l1')).toMatchObject({ title: 'Variante Boi', titleIsMoves: false, moves: null })
  })

  it('marks done, the suggested lesson, locked and past the free sample', () => {
    const groups = index(BISHOP, 'l6', new Set(['l9']))
    expect(['l1', 'l6', 'l4', 'l8', 'l9'].map((id) => row(groups, id).state)).toEqual(['done', 'current', 'open', 'locked', 'paywalled'])
    expect(groups[1]).toMatchObject({ done: 1, total: 4 })
  })

  it('reads the Caro-Kann titles "<moves>: <name>"', () => {
    const groups = index([{ part: 'LINES', branch: '4...Cc6', lessons: [lesson('c2', '6...Bg4 7.Db3 Db6: a troca de damas', '4...Cc6')] }])
    expect(groups[0].rows[0]).toMatchObject({ title: 'A troca de damas', titleIsMoves: false })
  })

  it('says how often the reply of a chapter is played, when it was measured', () => {
    expect(index().map((g) => g.percent)).toEqual([12, 35, undefined])
  })

  it('leaves nothing locked in a draft, whose author reads in any order', () => {
    const groups = courseIndex({ branches: BISHOP, nextLessonId: 'l6', paywalled: new Set(), openingName: 'Abertura do Bispo', tutorial: false, replies: {}, allOpen: true })
    expect(row(groups, 'l8')).toMatchObject({ state: 'open', opensAfter: null })
    expect(row(groups, 'l6').state).toBe('current')
  })

  it('says which lesson opens a locked one, once a chapter, and when a finished one comes back', () => {
    const groups = index()
    expect(row(groups, 'l8')).toMatchObject({ opensAfter: 6, firstShut: true })
    expect(row(groups, 'l14')).toMatchObject({ opensAfter: 8, firstShut: false })
    const paid = index(BISHOP, 'l6', new Set(['l8', 'l14', 'l9']))
    expect(['l8', 'l14', 'l9'].map((id) => row(paid, id).firstShut)).toEqual([true, false, true])
    expect(row(groups, 'l1').back).toBe('volta amanhã')
    expect(row(groups, 'l6')).toMatchObject({ opensAfter: null, back: null })
  })
})

const due = (lessonId: string, exerciseId = `e-${lessonId}`): DueReview => ({
  nextReview: '2026-12-10T00:00:00.000Z',
  easinessFactor: 2.5,
  daysAway: 6,
  exercise: {
    id: exerciseId,
    title: 'Practice',
    cardKind: null,
    studentMoves: 6,
    lesson: { id: lessonId, title: 'x', order: 1, opening: { name: 'Abertura do Bispo', slug: 'abertura-do-bispo', language: 'pt' } },
  },
})

describe('courseReviews', () => {
  it('counts the due reviews of the course alone, opening the oldest', () => {
    const queue = [due('other'), due('l1'), due('l2')]
    expect(courseReviews(['l1', 'l2'], queue)).toEqual({ count: 2, href: '/lessons/l1?exercise=e-l1' })
    expect(courseReviews(['l3'], queue)).toBeNull()
  })
})

describe('courseAction', () => {
  it('sends to the due reviews of this course first, oldest first', () => {
    const action = courseAction(index(), [due('l1'), due('other-course'), due('l3')])
    expect(action).toMatchObject({ kind: 'review', count: 2, href: '/lessons/l1?exercise=e-l1' })
    expect(action.kind === 'review' && action.next?.id).toBe('l6')
  })

  it('continues on the suggested lesson when nothing is due', () => {
    expect(courseAction(index(), [])).toMatchObject({ kind: 'continue', row: { id: 'l6', number: 6 } })
  })

  it('invites to start when nothing is done yet', () => {
    const fresh = BISHOP.map((b) => ({ ...b, lessons: b.lessons.map((l) => ({ ...l, state: 'OPEN' as const })) }))
    expect(courseAction(index(fresh, 'l1'), [])).toMatchObject({ kind: 'start', row: { id: 'l1', number: 1 } })
  })

  it('asks to unlock when every lesson left is past the free sample', () => {
    const paywalled = new Set(['l6', 'l8', 'l14', 'l4', 'l5', 'l9'])
    expect(courseAction(index(BISHOP, 'l6', paywalled), [])).toMatchObject({ kind: 'unlock', row: { id: 'l6' } })
  })

  it('never sends back to what an opening is whoever is past it', () => {
    const start: TrackBranch = { part: 'START', branch: null, lessons: [lesson('s0', 'O que é uma abertura', null, 'OPEN', 0)] }
    const finished = BISHOP.map((b) => ({ ...b, lessons: b.lessons.map((l) => ({ ...l, state: 'DONE' as const })) }))
    expect(courseAction(index([start, ...finished], null), [])).toEqual({ kind: 'finished' })
    // The next line is not theirs yet: what is offered is the rest of the course.
    expect(courseAction(index([start, ...BISHOP], 'l6', new Set(['l6', 'l8', 'l14', 'l4', 'l5', 'l9'])), [])).toMatchObject({ kind: 'unlock' })
    const fresh = BISHOP.map((b) => ({ ...b, lessons: b.lessons.map((l) => ({ ...l, state: 'OPEN' as const })) }))
    expect(courseAction(index([start, ...fresh], 's0'), [])).toMatchObject({ kind: 'start', row: { id: 's0' } })
  })

  it('only offers what an opening is: the course starts at its idea', () => {
    const start: TrackBranch = { part: 'START', branch: null, lessons: [{ ...lesson('s0', 'O que é uma abertura', null, 'OPEN', 0), optional: true }, lesson('s1', 'A ideia', null, 'OPEN', 0.5)] }
    const fresh = BISHOP.map((b) => ({ ...b, lessons: b.lessons.map((l) => ({ ...l, state: 'OPEN' as const })) }))
    const groups = index([start, ...fresh], null)
    expect(groups[0].rows.map((r) => r.optional)).toEqual([true, false])
    expect(courseAction(groups, [])).toMatchObject({ kind: 'start', row: { id: 's1' } })
  })

  it('has nothing to push once every lesson is done and nothing is due', () => {
    const done = BISHOP.map((b) => ({ ...b, lessons: b.lessons.map((l) => ({ ...l, state: 'DONE' as const })) }))
    expect(courseAction(index(done, null), [])).toEqual({ kind: 'finished' })
  })
})

describe('notebookNotes', () => {
  const note = (lessonId: string): LessonNote => ({ lessonId, plan: `plano de ${lessonId}`, fen: `fen-${lessonId}` })

  it('shows the furthest lesson, and keeps the others behind it, the first two with their board', () => {
    const { shown, more } = notebookNotes([note('l1'), note('l3'), note('l4'), note('l6')], index())
    expect(shown.map((n) => [n.note.lessonId, n.row.number, n.board])).toEqual([['l6', 6, true]])
    expect(more.map((n) => [n.note.lessonId, n.board])).toEqual([['l4', true], ['l3', false], ['l1', false]])
  })

  it('drops a note whose lesson is not in the index', () => {
    expect(notebookNotes([note('gone')], index()).shown).toEqual([])
  })
})
