import { SignJWT } from 'jose'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SESSION_COOKIE, decrypt, encrypt, tokenLife } from '../session'
import { needsRenewal, renewedSessionCookie } from '../session-renewal'

vi.mock('next/headers', () => ({ cookies: vi.fn() }))

const NOW = new Date('2026-12-24T12:00:00Z')
const HOUR = 3_600
const DAY = 24 * HOUR
const seconds = NOW.getTime() / 1000

const token = (ageS: number, lifeS = 30 * DAY) =>
  new SignJWT({ sub: 'u1' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt(seconds - ageS)
    .setExpirationTime(seconds - ageS + lifeS)
    .sign(new TextEncoder().encode('api'))

const session = async (apiToken: string) => encrypt({ userId: 'u1', email: 'v@visitante.invalid', role: 'STUDENT', apiToken })

const page = (cookie: string | undefined, headers: Record<string, string> = { 'sec-fetch-dest': 'document' }, method = 'GET') => ({
  method,
  headers: new Headers(headers),
  cookies: { get: () => (cookie ? { value: cookie } : undefined) },
})

const user = { id: 'u1', email: 'v@visitante.invalid', name: 'Visitante', role: 'STUDENT', styleArchetype: 'Solid', xp: 0, streak: 0 }
const api = vi.fn()

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.stubGlobal('fetch', api)
})
afterEach(() => {
  api.mockReset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('tokenLife', () => {
  it('reads the dates the API wrote', async () => {
    expect(tokenLife(await token(HOUR))).toEqual({ issuedAt: seconds - HOUR, expiresAt: seconds - HOUR + 30 * DAY })
  })

  it('gives a week to something that is not a JWT', () => {
    expect(tokenLife('t', NOW)).toEqual({ issuedAt: seconds, expiresAt: seconds + 7 * DAY })
  })
})

describe('needsRenewal', () => {
  it('waits a day', async () => {
    expect(needsRenewal(await token(DAY - 60), NOW)).toBe(false)
    expect(needsRenewal(await token(DAY), NOW)).toBe(true)
  })
})

describe('renewedSessionCookie', () => {
  it('trades a token older than a day and keeps the cookie as long as the new one lasts', async () => {
    const fresh = await token(0)
    api.mockResolvedValue(Response.json({ token: fresh, user }))
    const old = await token(6 * DAY)

    const cookie = await renewedSessionCookie(page(await session(old)))

    expect(api).toHaveBeenCalledOnce()
    const [url, init] = api.mock.calls[0]
    expect(url).toMatch(/\/auth\/renew$/)
    expect(init.headers.get('authorization')).toBe(`Bearer ${old}`)
    expect(cookie).toMatchObject({ name: SESSION_COOKIE, httpOnly: true, sameSite: 'lax', path: '/' })
    expect(cookie!.expires.getTime()).toBe((seconds + 30 * DAY) * 1000)
    expect(await decrypt(cookie!.value)).toMatchObject({ userId: 'u1', apiToken: fresh, styleArchetype: 'Solid' })
  })

  it('leaves a token from today alone', async () => {
    expect(await renewedSessionCookie(page(await session(await token(HOUR))))).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })

  it('ignores background requests, form posts, visitors and forged cookies', async () => {
    const cookie = await session(await token(2 * DAY))
    expect(await renewedSessionCookie(page(cookie, { 'sec-fetch-dest': 'empty' }))).toBeNull()
    expect(await renewedSessionCookie(page(cookie, undefined, 'POST'))).toBeNull()
    expect(await renewedSessionCookie(page(undefined))).toBeNull()
    expect(await renewedSessionCookie(page('forged'))).toBeNull()
    expect(api).not.toHaveBeenCalled()
  })

  it('keeps the old session when the API refuses or does not answer', async () => {
    const cookie = await session(await token(2 * DAY))
    api.mockResolvedValueOnce(new Response('', { status: 401 }))
    expect(await renewedSessionCookie(page(cookie))).toBeNull()
    api.mockRejectedValueOnce(new Error('timeout'))
    expect(await renewedSessionCookie(page(cookie))).toBeNull()
  })
})
