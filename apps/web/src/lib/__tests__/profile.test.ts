import { describe, it, expect } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { formatMemberSince, formatNextReview, lessonShortTitle, levelTitle, percent, streakStatus, styleTagLabel, weekActivity } from '../profile'

// The Brasília clock, whatever the machine's time zone.
const at = (day: number, hour: number) => new Date(Date.UTC(2026, 8, day, hour + 3))
const now = at(26, 9)
const iso = (day: number, hour = 12) => at(day, hour).toISOString()

describe('percent', () => {
  it('should return 0 when there is nothing to complete', () => {
    expect(percent(0, 0)).toBe(0)
  })

  it('should round to the nearest integer', () => {
    expect(percent(1, 3)).toBe(33)
  })
})

describe('streakStatus', () => {
  it('should be none when the user never studied', () => {
    expect(streakStatus(0, null, now)).toBe('none')
  })

  it('should be broken when the effective streak is 0', () => {
    expect(streakStatus(0, iso(20), now)).toBe('broken')
  })

  it('should be at-risk when the last session was yesterday', () => {
    expect(streakStatus(3, iso(25, 23), now)).toBe('at-risk')
  })

  it('should be active when the user already studied today', () => {
    expect(streakStatus(3, iso(26, 8), now)).toBe('active')
  })
})

describe('formatNextReview', () => {
  it('should say "hoje" for a review later today', () => {
    expect(formatNextReview(iso(26, 20), 'pt', now)).toBe('hoje')
  })

  it('should say "amanhã" for the next calendar day', () => {
    expect(formatNextReview(iso(27, 1), 'pt', now)).toBe('amanhã')
  })

  it('should count the days for later reviews', () => {
    expect(formatNextReview(iso(30), 'pt', now)).toBe('em 4 dias')
  })

  it('should speak the interface language', () => {
    expect([iso(26, 20), iso(27, 1), iso(30)].map((date) => formatNextReview(date, 'en', now))).toEqual(['today', 'tomorrow', 'in 4 days'])
    expect([iso(26, 20), iso(27, 1), iso(30)].map((date) => formatNextReview(date, 'es', now))).toEqual(['hoy', 'mañana', 'dentro de 4 días'])
  })
})

describe('weekActivity', () => {
  // 2026-09-26 is a Saturday.
  it('should start the week on Monday and flag today and future days', () => {
    const week = weekActivity(null, 0, 'pt', now)
    expect(week.map((d) => d.label)).toEqual(['S', 'T', 'Q', 'Q', 'S', 'S', 'D'])
    expect(week[5]).toMatchObject({ name: 'sábado', isToday: true, isFuture: false })
    expect(week[6].isFuture).toBe(true)
  })

  it('should name the days in the interface language', () => {
    expect(weekActivity(null, 0, 'en', now).map((d) => d.label)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S'])
    expect(weekActivity(null, 0, 'en', now)[5].name).toBe('Saturday')
    expect(weekActivity(null, 0, 'es', now).map((d) => d.label)).toEqual(['L', 'M', 'M', 'J', 'V', 'S', 'D'])
    expect(weekActivity(null, 0, 'es', now)[5].name).toBe('sábado')
  })

  it('should mark the run of consecutive days ending on the last study date', () => {
    const studied = weekActivity(iso(26, 8), 3, 'pt', now).map((d) => d.studied)
    expect(studied).toEqual([false, false, false, true, true, true, false])
  })

  it('should show a day saved by a streak freeze apart, without counting it as studied', () => {
    const week = weekActivity(iso(26, 8), 3, 'pt', now, ['2026-09-25'])
    expect(week.map((d) => d.studied)).toEqual([false, false, true, true, false, true, false])
    expect(week.map((d) => d.frozen)).toEqual([false, false, false, false, true, false, false])
  })

  it('should follow the Brasília calendar at night, when UTC is already on the next day', () => {
    // Wednesday 22h30 in Brasília, Thursday 01h30 UTC (the server's clock).
    const wednesdayNight = new Date('2026-12-24T01:30:00Z')
    const week = weekActivity(wednesdayNight.toISOString(), 1, 'pt', wednesdayNight)
    expect(week.findIndex((d) => d.isToday)).toBe(2)
    expect(week[2]).toMatchObject({ name: 'quarta-feira', studied: true })
    expect(week[3]).toMatchObject({ isFuture: true, studied: false })
    expect(streakStatus(1, wednesdayNight.toISOString(), wednesdayNight)).toBe('active')
    expect(formatNextReview('2026-12-24T03:00:00Z', 'pt', wednesdayNight)).toBe('amanhã')
  })

  it('should keep a broken run visible on the days it happened', () => {
    const studied = weekActivity(iso(23), 2, 'pt', now).map((d) => d.studied)
    expect(studied).toEqual([false, true, true, false, false, false, false])
  })
})

describe('levelTitle', () => {
  it('should map level ranges to titles', () => {
    const titles = messagesFor('pt').profile.levels
    expect(levelTitle(1, titles)).toBe('Iniciante')
    expect(levelTitle(4, titles)).toBe('Aprendiz')
    expect(levelTitle(6, titles)).toBe('Praticante')
    expect(levelTitle(12, titles)).toBe('Estrategista')
    expect(levelTitle(20, titles)).toBe('Mestre')
  })

  it('should take the titles of the interface language', () => {
    expect(levelTitle(4, messagesFor('en').profile.levels)).toBe('Apprentice')
    expect(levelTitle(20, messagesFor('es').profile.levels)).toBe('Maestro')
  })
})

describe('styleTagLabel', () => {
  it('should name a known tag in the interface language and keep an unknown one', () => {
    expect(styleTagLabel('Solid', messagesFor('pt').profile.styleTags)).toBe('Sólida')
    expect(styleTagLabel('Solid', messagesFor('en').profile.styleTags)).toBe('Solid')
    expect(styleTagLabel('Aggressive', messagesFor('es').profile.styleTags)).toBe('Agresiva')
    expect(styleTagLabel('Hypermodern', messagesFor('pt').profile.styleTags)).toBe('Hypermodern')
  })
})

describe('formatMemberSince', () => {
  it('should write month and year the way each language does', () => {
    const date = new Date(2026, 8, 3).toISOString()
    expect(formatMemberSince(date, 'pt')).toBe('setembro de 2026')
    expect(formatMemberSince(date, 'en')).toBe('September 2026')
    expect(formatMemberSince(date, 'es')).toBe('septiembre de 2026')
  })
})

describe('lessonShortTitle', () => {
  it('should drop the opening name prefix', () => {
    expect(lessonShortTitle('Abertura Inglesa: Básico da abertura', 'Abertura Inglesa')).toBe('Básico da abertura')
  })

  it('should keep titles without the prefix', () => {
    expect(lessonShortTitle('Giuoco Piano', 'Italian Game')).toBe('Giuoco Piano')
  })
})
