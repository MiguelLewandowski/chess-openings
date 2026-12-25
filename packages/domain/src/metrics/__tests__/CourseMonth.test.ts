import { describe, expect, it } from 'vitest'
import { courseMonth, isMonth, monthRange, saleTally } from '../CourseMonth'

const people = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `u${i}`, email: `aluno${i}@escola.com.br`, role: 'STUDENT' }))
const rows = (count: number, lessonId: string) => Array.from({ length: count }, (_, i) => ({ userId: `u${i}`, lessonId }))
const LESSONS = [{ id: 'a', title: 'A ideia' }, { id: 'b', title: 'O ataque' }, { id: 'c', title: 'O final' }]
const BASE = { sales: saleTally({ approved: 2, reversed: 1 }), viewers: 40, buyers: 6, redemptions: 2, lessons: LESSONS, accounts: people(8), starts: [], practices: [] }

describe('courseMonth', () => {
  it('counts people, not clicks, and shows where they stop', () => {
    const month = courseMonth({ ...BASE, starts: [...rows(8, 'a'), ...rows(8, 'a'), ...rows(6, 'b')], practices: [...rows(7, 'a'), ...rows(7, 'a')] })
    expect(month).toEqual({
      sales: 3,
      refunds: 1,
      kept: 2,
      viewers: 40,
      buyers: 6,
      redemptions: 2,
      students: 8,
      lessonsDone: 7,
      lessons: [
        { title: 'A ideia', started: 8, completed: 7 },
        { title: 'O ataque', started: 6, completed: 0 },
        { title: 'O final', started: 0, completed: 0 },
      ],
    })
  })

  it('does not tell a group of under five', () => {
    const month = courseMonth({ ...BASE, starts: rows(5, 'a'), practices: rows(4, 'b') })
    expect(month.lessons).toEqual([
      { title: 'A ideia', started: 5, completed: 0 },
      { title: 'O ataque', started: null, completed: null },
      { title: 'O final', started: 0, completed: 0 },
    ])
    const few = courseMonth({ ...BASE, viewers: 4, buyers: 1, practices: rows(4, 'a') })
    expect(few).toMatchObject({ viewers: null, buyers: null, students: null, lessonsDone: null })
  })

  it('leaves out the house: admins, demo and excluded accounts', () => {
    const accounts = people(8).map((account, i) => (i === 0 ? { ...account, role: 'ADMIN' } : account))
    const month = courseMonth({ ...BASE, accounts, excludedEmails: ['aluno1@escola.com.br'], practices: rows(8, 'a') })
    expect(month.students).toBe(6)
  })

  it('a practice counts as a start', () => {
    expect(courseMonth({ ...BASE, practices: rows(6, 'a') }).lessons[0]).toMatchObject({ started: 6, completed: 6 })
  })
})

describe('month', () => {
  it('goes from the first midnight in Brasília to the next month', () => {
    expect(monthRange('2026-12')).toEqual({ from: new Date('2026-12-01T03:00:00Z'), to: new Date('2027-01-01T03:00:00Z') })
  })

  it.each([['2026-12', true], ['2026-13', false], ['2026-1', false], ['', false]])('%s: %s', (value, valid) => {
    expect(isMonth(value)).toBe(valid)
  })
})
