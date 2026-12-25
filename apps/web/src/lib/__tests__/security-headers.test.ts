import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import nextConfig from '../../../next.config'
import { proxy } from '../../proxy'
import { createSession } from '../session'

const setCookie = vi.hoisted(() => vi.fn())
vi.mock('next/headers', () => ({ cookies: async () => ({ set: setCookie }) }))

describe('protections in next.config', () => {
  it('sends the headers on every path', async () => {
    const [rule, ...others] = await nextConfig.headers!()
    expect(others).toEqual([])
    expect(rule.source).toBe('/:path*')
    expect(Object.fromEntries(rule.headers.map(({ key, value }) => [key, value]))).toEqual({
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com",
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=()',
      'Strict-Transport-Security': 'max-age=31536000',
    })
    expect(nextConfig.poweredByHeader).toBe(false)
  })

  it('keeps the image optimizer off and the bodies small', () => {
    expect(nextConfig.images?.unoptimized).toBe(true)
    expect(nextConfig.experimental?.serverActions?.bodySizeLimit).toBe('64kb')
    expect(nextConfig.experimental?.proxyClientMaxBodySize).toBe('128kb')
  })
})

describe('content policy in report mode', () => {
  const policyOf = async (path: string) => (await proxy(new NextRequest(`https://example.com${path}`))).headers.get('content-security-policy-report-only')

  it('goes on every page, in every language, with a nonce of its own', async () => {
    const policies = await Promise.all(['/', '/login', '/en/login'].map(policyOf))
    for (const policy of policies) {
      expect(policy).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]{20,}'/)
      expect(policy).not.toContain('unsafe-eval')
      expect(policy).toContain('; frame-src https://www.youtube-nocookie.com https://player.vimeo.com;')
    }
    expect(new Set(policies).size).toBe(policies.length)
  })

  it('hands the same policy to the page, where Next takes the nonce from', async () => {
    const { headers } = await proxy(new NextRequest('https://example.com/login'))
    expect(headers.get('x-middleware-request-content-security-policy-report-only')).toBe(headers.get('content-security-policy-report-only'))
  })
})

describe('session cookie', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is out of reach of scripts, https only in production, same site and lasts 7 days', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SESSION_SECRET', 'test-secret')
    await createSession({ userId: 'u', email: 'a@chess.dev', role: 'STUDENT', apiToken: 't' })

    const [name, , options] = setCookie.mock.calls[0]
    expect(name).toBe('session')
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
    const days = (options.expires.getTime() - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(6.9)
    expect(days).toBeLessThanOrEqual(7)
  })
})
