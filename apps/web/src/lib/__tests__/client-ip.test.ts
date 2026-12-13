import { describe, it, expect } from 'vitest'
import { clientIpFrom } from '../client-ip'

const headers = (values: Record<string, string>) => new Headers(values)

describe('clientIpFrom', () => {
  it('prefers the address the proxy sets in X-Real-IP', () => {
    expect(clientIpFrom(headers({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('takes the last X-Forwarded-For entry, the one the proxy appended', () => {
    // "6.6.6.6" was typed by the client; the proxy added the real address at the end.
    expect(clientIpFrom(headers({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }))).toBe('203.0.113.9')
  })

  it('returns null without proxy headers', () => {
    expect(clientIpFrom(headers({}))).toBeNull()
  })
})
