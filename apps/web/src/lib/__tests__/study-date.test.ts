import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { weekActivity } from '../profile'
import { formatStudyDate, studyDayTitle } from '../study-date'

describe('the date of the student at 10:30 pm in Brasília, already the next day on the server', () => {
  const now = new Date('2026-12-24T01:30:00Z')

  beforeAll(() => void vi.stubEnv('TZ', 'UTC'))
  afterAll(() => void vi.unstubAllEnvs())

  it('should be read on a clock in UTC', () => {
    expect(now.getHours()).toBe(1)
    expect(now.getDate()).toBe(24)
  })

  it('should write the day the student is living, in the three languages', () => {
    expect(studyDayTitle('pt', now)).toBe('quarta-feira, 23 de dezembro')
    expect(studyDayTitle('en', now)).toBe('Wednesday, December 23')
    expect(studyDayTitle('es', now)).toBe('miércoles, 23 de diciembre')
  })

  it('should mark Wednesday as today in the week', () => {
    const today = weekActivity(now.toISOString(), 1, 'pt', now).filter((day) => day.isToday)
    expect(today).toMatchObject([{ name: 'quarta-feira', studied: true }])
  })

  it('should not let the caller change the time zone', () => {
    expect(formatStudyDate('pt', now, { day: 'numeric', timeZone: 'UTC' })).toBe('23')
  })
})
