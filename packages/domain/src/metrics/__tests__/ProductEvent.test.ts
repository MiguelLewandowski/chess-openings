import { describe, it, expect } from 'vitest'
import { addDays, isInternalAccount, isLikelyBot, metricsDay, weekStart } from '../ProductEvent'

describe('metricsDay', () => {
  it('uses the Brasília calendar day (UTC-3)', () => {
    expect(metricsDay(new Date('2026-12-15T02:59:00Z'))).toBe('2026-12-14')
    expect(metricsDay(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-15')
  })

  it('adds days and finds the Monday of the week', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-12-01', -1)).toBe('2026-11-30')
    expect(weekStart('2026-12-15')).toBe('2026-12-14') // a Tuesday
    expect(weekStart('2026-12-14')).toBe('2026-12-14') // a Monday
    expect(weekStart('2026-12-20')).toBe('2026-12-14') // a Sunday
  })
})

describe('isLikelyBot', () => {
  it('lets ordinary browsers through and stops crawlers, previews and headless browsers', () => {
    expect(isLikelyBot('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1')).toBe(false)
    expect(isLikelyBot('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true)
    expect(isLikelyBot('Slackbot-LinkExpanding 1.0')).toBe(true)
    expect(isLikelyBot('Mozilla/5.0 HeadlessChrome/120')).toBe(true)
    expect(isLikelyBot(null)).toBe(true)
  })
})

describe('isInternalAccount', () => {
  it('leaves out admins, the demo accounts and test addresses', () => {
    expect(isInternalAccount({ email: 'dono@gmail.com', role: 'ADMIN' })).toBe(true)
    expect(isInternalAccount({ email: 'aluno@chess.dev', role: 'STUDENT' })).toBe(true)
    expect(isInternalAccount({ email: 'qa+1@example.com', role: 'STUDENT' })).toBe(true)
    expect(isInternalAccount({ email: 'x@foo.test', role: 'STUDENT' })).toBe(true)
    expect(isInternalAccount({ email: 'Teste@Gmail.com', role: 'STUDENT' }, ['teste@gmail.com'])).toBe(true)
  })

  it('keeps real students and guests', () => {
    expect(isInternalAccount({ email: 'maria@gmail.com', role: 'STUDENT' })).toBe(false)
    expect(isInternalAccount({ email: 'visitante-123@visitante.invalid', role: 'STUDENT' })).toBe(false)
  })
})
