import { describe, it, expect } from 'vitest'
import { InvalidProductEventError, RecordProductEvent } from '../RecordProductEvent'
import type { ProductEvent } from '../../metrics/ProductEvent'
import type { IProductEventRepository } from '../../repositories/IProductEventRepository'
import type { IVisitorHasher } from '../../services/IVisitorHasher'

function fakes({ lessons = ['l1', 'l2'], saltAvailable = true }: { lessons?: string[]; saltAvailable?: boolean } = {}) {
  const stored: ProductEvent[] = []
  const hashed: { day: string; ip: string; userAgent: string }[] = []
  const events: IProductEventRepository = {
    recordOnce: async (event) => {
      if (stored.some((s) => s.key === event.key)) return false
      stored.push(event)
      return true
    },
    countVisitors: async (about) =>
      stored.filter((s) => (['type', 'day', 'address', 'course', 'place'] as const).every((field) => s[field] === about[field])).length,
    lessonExists: async (lessonId) => lessons.includes(lessonId),
    publishedCourse: async (slug) => ({ francesa: 'francesa', 'bispo-tatico': 'bispo', caro: 'caro' })[slug] ?? null,
  }
  const hasher: IVisitorHasher = {
    hash: async (day, ip, userAgent) => {
      hashed.push({ day, ip, userAgent })
      if (!saltAvailable) return null
      return { visitor: `h-${day}-${ip.length}-${userAgent}`, address: `a-${day}-${ip.length}` }
    },
  }
  return { events, hasher, stored, hashed }
}

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
const at = (iso: string) => () => new Date(iso)

describe('RecordProductEvent', () => {
  it('counts a visit once a day per visitor, by the Brasília day, without keeping the IP', async () => {
    const { events, hasher, stored, hashed } = fakes()
    // 01:30 UTC on the 15th is still the 14th in Brasília (UTC-3).
    const record = new RecordProductEvent(events, hasher, at('2026-12-15T01:30:00Z'))

    expect(await record.execute({ type: 'visit', ip: '203.0.113.5', userAgent: CHROME })).toEqual({ recorded: true })
    expect(await record.execute({ type: 'visit', ip: '203.0.113.5', userAgent: CHROME })).toEqual({ recorded: false })

    expect(hashed[0]).toEqual({ day: '2026-12-14', ip: '203.0.113.5', userAgent: CHROME })
    expect(stored).toHaveLength(1)
    expect(stored[0]).toMatchObject({ type: 'visit', day: '2026-12-14', userId: null, lessonId: null })
    expect(stored[0].address).toBe('a-2026-12-14-11')
    expect(JSON.stringify(stored[0])).not.toContain('203.0.113.5')
  })

  it('counts the page of a course once a day per visitor and course, and the touch in Buy also per place', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher, at('2026-12-25T15:00:00Z'))
    const visitor = { ip: '203.0.113.5', userAgent: CHROME, userId: 'u1' }
    for (const course of ['francesa', 'francesa', 'bispo-tatico', 'caro']) await record.execute({ type: 'course_view', course, source: 'youtube', ...visitor })
    for (const place of ['fim', 'fim', 'curso']) await record.execute({ type: 'buy_click', course: 'francesa', place, source: 'youtube', ...visitor })

    expect(stored.map((s) => [s.type, s.course, s.place, s.source, s.userId])).toEqual([
      ['course_view', 'francesa', null, 'youtube', null],
      ['course_view', 'bispo', null, 'youtube', null],
      ['course_view', 'caro', null, 'youtube', null],
      ['buy_click', 'francesa', 'fim', null, null],
      ['buy_click', 'francesa', 'curso', null, null],
    ])
  })

  it('does not record a course or a place that does not exist, nor a robot, without an error', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher)
    const visitor = { ip: '203.0.113.5', userAgent: CHROME }
    const attempts = [
      { type: 'course_view', course: 'nao-existe', ...visitor },
      { type: 'course_view', ...visitor },
      { type: 'buy_click', course: 'francesa', place: 'rodape', ...visitor },
      { type: 'buy_click', course: 'nao-existe', place: 'fim', ...visitor },
      { type: 'course_view', course: 'francesa', ip: '203.0.113.5', userAgent: 'Googlebot/2.1' },
    ] as const
    for (const attempt of attempts) expect(await record.execute(attempt)).toEqual({ recorded: false })
    expect(stored).toEqual([])
  })

  it('counts at most five browsers of one address on the page of a course, whatever else they opened', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher)
    for (let i = 0; i < 7; i++) {
      for (const course of ['francesa', 'caro']) await record.execute({ type: 'course_view', course, ip: '203.0.113.5', userAgent: `${CHROME} ${i}` })
    }
    expect(stored.filter((s) => s.course === 'francesa')).toHaveLength(5)
    expect(stored.filter((s) => s.course === 'caro')).toHaveLength(5)
  })

  it('does not link a visit to the account, even when the visitor is signed in', async () => {
    const { events, hasher, stored } = fakes()
    await new RecordProductEvent(events, hasher).execute({ type: 'visit', ip: '203.0.113.5', userAgent: CHROME, userId: 'u1' })
    expect(stored[0].userId).toBeNull()
  })

  it('keeps where a visit came from as one word, and on nothing else', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher)
    await record.execute({ type: 'visit', ip: '203.0.113.5', userAgent: CHROME, source: 'youtube' })
    await record.execute({ type: 'demo_done', ip: '203.0.113.5', userAgent: CHROME, source: 'youtube' })
    expect(stored.map((s) => [s.type, s.source])).toEqual([['visit', 'youtube'], ['demo_done', null]])
  })

  it('counts a finished demonstration and a diagnosis once a day per visitor, without the account', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher, at('2026-12-14T15:00:00Z'))
    for (const type of ['demo_done', 'diagnosis_ready', 'demo_done'] as const) await record.execute({ type, ip: '203.0.113.5', userAgent: CHROME, userId: 'u1' })
    expect(stored.map((s) => [s.type, s.userId])).toEqual([['demo_done', null], ['diagnosis_ready', null]])
  })

  it('ignores robots and link previews', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher)
    for (const userAgent of ['Googlebot/2.1', 'facebookexternalhit/1.1', 'Mozilla/5.0 HeadlessChrome/131.0', 'WhatsApp/2.23', '']) {
      expect(await record.execute({ type: 'visit', ip: '203.0.113.5', userAgent })).toEqual({ recorded: false })
    }
    expect(stored).toHaveLength(0)
  })

  it('stops counting new browsers from one address after five a day', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher, at('2026-12-14T15:00:00Z'))
    for (let i = 0; i < 7; i++) await record.execute({ type: 'visit', ip: '203.0.113.5', userAgent: `${CHROME} ${i}` })
    expect(stored).toHaveLength(5)
    // Another address still counts.
    expect(await record.execute({ type: 'visit', ip: '198.51.100.77', userAgent: CHROME })).toEqual({ recorded: true })
  })

  it('does not count a visit when the day has no salt (a late request after the day turned)', async () => {
    const { events, hasher, stored } = fakes({ saltAvailable: false })
    expect(await new RecordProductEvent(events, hasher).execute({ type: 'visit', ip: '203.0.113.5', userAgent: CHROME })).toEqual({ recorded: false })
    expect(stored).toHaveLength(0)
  })

  it('refuses the start of a lesson that does not exist', async () => {
    const { events, hasher, stored } = fakes({ lessons: ['l1'] })
    await expect(new RecordProductEvent(events, hasher).execute({ type: 'lesson_start', userId: 'u1', lessonId: 'nope' })).rejects.toBeInstanceOf(
      InvalidProductEventError,
    )
    expect(stored).toHaveLength(0)
  })

  it('counts a lesson start once a day per account and lesson', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher, at('2026-12-14T15:00:00Z'))

    expect(await record.execute({ type: 'lesson_start', userId: 'u1', lessonId: 'l1' })).toEqual({ recorded: true })
    expect(await record.execute({ type: 'lesson_start', userId: 'u1', lessonId: 'l1' })).toEqual({ recorded: false })
    expect(await record.execute({ type: 'lesson_start', userId: 'u1', lessonId: 'l2' })).toEqual({ recorded: true })

    expect(stored.map((e) => [e.type, e.userId, e.lessonId, e.visitor])).toEqual([
      ['lesson_start', 'u1', 'l1', null],
      ['lesson_start', 'u1', 'l2', null],
    ])
  })

  it('counts the sign-up of an account once, and its finished day once a day', async () => {
    const { events, hasher, stored } = fakes()
    const record = new RecordProductEvent(events, hasher)
    expect(await record.execute({ type: 'signup', userId: 'u1' })).toEqual({ recorded: true })
    expect(await record.execute({ type: 'signup', userId: 'u1' })).toEqual({ recorded: false })
    expect(await record.execute({ type: 'session_done', userId: 'u1' })).toEqual({ recorded: true })
    expect(await record.execute({ type: 'session_done', userId: 'u1' })).toEqual({ recorded: false })
    expect(stored).toHaveLength(2)
  })

  it.each([
    ['a visit without address', { type: 'visit' as const, userAgent: CHROME }],
    ['a finished day without account', { type: 'session_done' as const }],
    ['a lesson start without account', { type: 'lesson_start' as const, lessonId: 'l1' }],
    ['a lesson start without lesson', { type: 'lesson_start' as const, userId: 'u1' }],
    ['a sign-up without account', { type: 'signup' as const }],
  ])('refuses %s', async (_case, input) => {
    const { events, hasher } = fakes()
    await expect(new RecordProductEvent(events, hasher).execute(input)).rejects.toBeInstanceOf(InvalidProductEventError)
  })
})
