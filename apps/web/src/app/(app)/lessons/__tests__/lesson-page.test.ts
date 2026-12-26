import type { ComponentType, ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LessonDetail } from '@chess-openings/domain'
import { ChallengeLesson } from '@/components/challenge/ChallengeLessonLoader'
import LessonSession from '@/components/chess/LessonSession'
import { apiClient, type DueReview } from '@/lib/api-client'
import LessonPage from '../[lessonId]/page'

vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Map() }))
vi.mock('@/lib/session', () => ({ getSession: async () => ({ userId: 'u', email: 'aluno@example.com', apiToken: 'token' }) }))

const move = (id: string, parentId: string | null, san: string, fen: string, isOpponentResponse: boolean) => ({ id, parentId, san, fen, isOpponentResponse, coachInsights: null, visualMarkers: null, share: null, alternatives: null })
const MOVES = [
  move('m1', null, 'e4', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', false),
  move('m2', 'm1', 'e5', 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', true),
  move('m3', 'm2', 'Bc4', 'rnbqkbnr/pppp1ppp/8/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR b KQkq - 1 2', false),
]
const exercise = (id: string, type: 'THEORY' | 'PRACTICE') => ({ id, type, title: 'Dois', description: null, initialFen: null, cardKind: null, challenges: null, played: type === 'PRACTICE', moves: MOVES })
const lesson = {
  id: 'l2',
  title: 'Dois',
  order: 2,
  videoUrl: null,
  promise: null,
  knownMoves: 0,
  paths: { seen: 0, total: 1, next: ['e4', 'e5', 'Bc4'], fresh: null, freshReply: null },
  changed: true,
  opening: { name: 'Curso', slug: 'curso', language: 'pt', isTutorial: false, lessons: [{ id: 'l1', order: 1, title: 'Um' }, { id: 'l2', order: 2, title: 'Dois' }] },
  exercises: [exercise('theory', 'THEORY'), exercise('practice', 'PRACTICE')],
} as unknown as LessonDetail
const due = (id: string, lessonId: string) => ({ nextReview: '2026-12-20T00:00:00.000Z', easinessFactor: 2.5, daysAway: 9, exercise: { id, title: id, cardKind: null, studentMoves: 2, lesson: { id: lessonId, title: lessonId, order: 1, opening: { name: 'Curso', slug: 'curso', language: 'pt' } } } }) as DueReview

function find<P>(component: ComponentType<P>, node: ReactNode): P | null {
  if (Array.isArray(node)) return node.map((child) => find(component, child)).find(Boolean) ?? null
  if (!node || typeof node !== 'object' || !('props' in node)) return null
  const { type, props } = node as ReactElement<{ children?: ReactNode }>
  return type === component ? (props as P) : find(component, props.children)
}
const findSession = (node: ReactNode) => find(LessonSession, node)
const open = async (id: string) => findSession(await LessonPage({ params: Promise.resolve({ lessonId: id }), searchParams: Promise.resolve({ exercise: 'practice' }) }))

describe('the page of a lesson asked for as a review', () => {
  beforeEach(() => {
    vi.spyOn(apiClient.progress, 'dueReviews').mockResolvedValue([due('practice', 'l2'), due('other', 'l1')])
  })
  const serve = (changed: boolean) => vi.spyOn(apiClient.lessons, 'open').mockResolvedValue({ status: 'ok', lesson: { ...lesson, changed } })

  it('shows the line first when it changed after the student practised it, and still leads to the next review', async () => {
    serve(true)
    const session = await open('changed')
    expect(session).toMatchObject({ fromMemory: false, nextUrl: '/lessons/l1?exercise=other', opening: { changed: true, again: false }, review: { exerciseId: 'practice', paths: { seen: 1, total: 1 } } })
    expect(session?.loading).toBe(false)
  })

  it('asks for it from memory otherwise', async () => {
    serve(false)
    expect(await open('same')).toMatchObject({ fromMemory: true, nextUrl: '/lessons/l1?exercise=other', opening: { changed: false, again: true } })
  })
})

describe('the page of a lesson that is played once', () => {
  const card = { ...exercise('card', 'PRACTICE'), cardKind: 'CRITICAL', description: 'Onde fica o bispo?', initialFen: MOVES[1].fen, moves: [{ ...MOVES[2], parentId: null }] }
  const welcome = {
    ...lesson,
    id: 'l1',
    changed: true,
    part: 'START',
    opening: { ...lesson.opening, lessons: lesson.opening.lessons.map((l) => ({ ...l, part: 'START' })) },
    paths: null,
    exercises: [exercise('theory', 'THEORY'), { ...exercise('practice', 'PRACTICE'), description: 'Peças prontas ganham.' }, card],
  } as unknown as LessonDetail
  const visit = async (served: LessonDetail) => {
    vi.spyOn(apiClient.progress, 'dueReviews').mockResolvedValue([])
    vi.spyOn(apiClient.reminders, 'preference').mockResolvedValue({ ask: true } as never)
    vi.spyOn(apiClient.lessons, 'open').mockResolvedValue({ status: 'ok', lesson: served })
    return LessonPage({ params: Promise.resolve({ lessonId: `${served.id}-${served.part}-${Math.random()}` }), searchParams: Promise.resolve({}) })
  }

  it('plays the line once, asks what the author wrote and records the practice', async () => {
    const session = findSession(await visit(welcome))
    expect(session).toMatchObject({ once: { takeaway: 'Peças prontas ganham.' }, watch: { id: 'practice' }, fromMemory: false, hasPawn: false, reviewable: false, questions: { [MOVES[2].fen]: 'Onde fica o bispo?' } })
    expect(session?.invites?.email).toBeFalsy()
    expect(session?.nextUrl).toBe('/lessons/l2')
  })

  it('lets whoever knows what an opening is go to the next lesson, from the first one only', async () => {
    const skip = { href: '/lessons/l2', label: 'Já sei o que é uma abertura' }
    expect(findSession(await visit(welcome))?.opening).toMatchObject({ skip })
    expect(findSession(await visit({ ...welcome, id: 'l2' }))?.opening?.skip).toBeNull()
    expect(findSession(await visit({ ...welcome, part: 'GAMES', opening: lesson.opening }))?.opening?.skip).toBeNull()
    const series = { ...exercise('practice', 'PRACTICE'), moves: [], challenges: [{ kind: 'move' }] }
    expect(find(ChallengeLesson, await visit({ ...welcome, exercises: [series] } as unknown as LessonDetail))).toMatchObject({ skip })
  })

  it('leaves the lines as they are', async () => {
    const session = findSession(await visit({ ...welcome, part: 'LINES', opening: lesson.opening, changed: false }))
    expect(session).toMatchObject({ watch: { id: 'theory' }, practice: { id: 'practice' }, hasPawn: true, reviewable: true })
    expect(session?.once).toBeUndefined()
    expect(session?.opening?.skip).toBeNull()
  })
})
