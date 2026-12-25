import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { courseMonthCsv, reportMonth, shiftMonth, stopped } from '../course-month'

const NOW = new Date('2027-01-01T02:00:00Z') // still December in Brasília

describe('reportMonth', () => {
  it.each([
    ['2026-11', '2026-11'],
    ['2027-01', '2026-12'],
    ['2026-13', '2026-12'],
    [undefined, '2026-12'],
  ])('%s becomes %s', (asked, month) => {
    expect(reportMonth(asked, NOW)).toBe(month)
  })
})

it('walks the months across the year', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  expect(shiftMonth('2026-01', -1)).toBe('2025-12')
})

it('does not work out who stopped from a small group', () => {
  expect(stopped({ title: 'Um', started: 9, completed: 6 })).toBe(3)
  expect(stopped({ title: 'Um', started: null, completed: null })).toBeNull()
})

it('writes the page as a spreadsheet', () => {
  const report = {
    name: 'Defesa; do "Professor"', sales: 2, refunds: 1, kept: 1, viewers: 9, buyers: null, redemptions: 1, students: 6, lessonsDone: 5,
    lessons: [{ title: 'Um', started: 6, completed: 5 }, { title: 'Dois', started: null, completed: null }],
  }
  expect(courseMonthCsv(report, '2026-12', messagesFor('pt').courses.report)).toBe(
    '\uFEFF' +
      ['Curso;"Defesa; do ""Professor"""', 'Mês;2026-12', 'Compras aprovadas;2', 'Devolvidas;1', 'Vendas que contam;1', 'Viram a página do curso;9', 'Tocaram em Comprar;poucos ainda', 'Códigos usados;1', 'Alunos no mês;6', 'Lições feitas;5', '',
        'Lição;Abriram;Terminaram;Pararam', 'Um;6;5;1', 'Dois;poucos ainda;poucos ainda;poucos ainda', ''].join('\r\n'),
  )
})
