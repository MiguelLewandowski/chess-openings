import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import type { DueReview } from '../api-client'
import { wayOnToNextLesson } from '../lesson-way-on'

const due = { exercise: { id: 'ex2', lesson: { id: 'l2' } } } as DueReview
const after = (over: Partial<Parameters<typeof wayOnToNextLesson>[0]>) =>
  wayOnToNextLesson({ next: { id: 'l3' }, closed: false, queue: { next: null, left: 0 }, locale: 'pt', t: messagesFor('pt'), ...over })

describe('where the end of a lesson leads', () => {
  it('goes to the next lesson, even with reviews due', () => {
    expect(after({ queue: { next: due, left: 2 } })).toEqual({ url: '/lessons/l3', label: 'Próxima lição' })
  })

  it('goes back to the reviews of the day when the next lesson is closed to the student', () => {
    expect(after({ closed: true, queue: { next: due, left: 2 } })).toEqual({ url: '/lessons/l2?exercise=ex2', label: 'Próximo cartão (faltam 2)' })
  })

  it('goes to today once they are done, never to the closed lesson', () => {
    expect(after({ closed: true })).toEqual({ url: '/painel', label: 'Voltar para Hoje' })
  })

  it('leaves the end of the course to the page', () => {
    expect(after({ next: undefined })).toBeNull()
  })
})
