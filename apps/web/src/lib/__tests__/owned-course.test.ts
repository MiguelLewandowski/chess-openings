import { describe, expect, it } from 'vitest'
import type { OpeningDetail } from '@chess-openings/domain'
import { messagesFor } from '@/i18n/messages'
import { ownedCourse } from '../owned-course'

const lessons = [1, 2, 3].map((order) => ({ id: `l${order}`, title: `Finais de Exemplo: Ideia ${order}`, order, branch: null }))
const course = (over: object = {}) =>
  ({
    name: 'Finais de Exemplo',
    slug: 'finais-de-exemplo',
    language: 'pt',
    isTutorial: false,
    family: null,
    style: null,
    paths: [],
    chosenStyle: null,
    lessons,
    track: { branches: [], nextLessonId: 'l2' },
    cover: null,
    offer: { author: { name: 'Professor Exemplo', photo: null, bio: 'Conta aulas.', links: [] }, buyUrl: null, priceText: null },
    ...over,
  }) as unknown as OpeningDetail

const owned = (over?: object) => ownedCourse(course(over), 'pt', messagesFor('pt'))

describe('ownedCourse', () => {
  it('leads straight to the first lesson not done yet', () => {
    expect(owned().action).toMatchObject({ label: 'Jogar a lição 2', href: '/lessons/l2' })
  })

  it('names who teaches it', () => {
    expect(owned().author).toEqual({ name: 'Professor Exemplo', photo: null })
    expect(owned({ offer: null }).author).toBeNull()
  })

  it('leads to the course when every lesson is done, or there is a path to choose', () => {
    const page = { label: 'Abrir o curso', href: '/openings/finais-de-exemplo', lesson: null }
    expect(owned({ track: { branches: [], nextLessonId: null } }).action).toEqual(page)
    expect(owned({ family: 'finais-de-exemplo', paths: [{ style: 'SOLID' }, { style: 'AGGRESSIVE' }] }).action).toEqual(page)
  })
})
