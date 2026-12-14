import { describe, it, expect } from 'vitest'
import { guestTokenOf, notFoundHome, resetTokenFrom } from '../account'

describe('guestTokenOf', () => {
  it('hands over the API token of a guest session, so the sign-up keeps its progress', () => {
    expect(guestTokenOf({ email: 'visitante-1@visitante.invalid', apiToken: 'tok' })).toBe('tok')
  })

  it('hands over nothing for a real account or no session', () => {
    expect(guestTokenOf({ email: 'ana@example.com', apiToken: 'tok' })).toBeUndefined()
    expect(guestTokenOf(null)).toBeUndefined()
  })
})

describe('notFoundHome', () => {
  it('sends someone signed in to the dashboard and anyone else to the landing page', () => {
    expect(notFoundHome(true)).toBe('/painel')
    expect(notFoundHome(false)).toBe('/')
  })
})

describe('resetTokenFrom', () => {
  it('takes the token from the query, trimmed', () => {
    expect(resetTokenFrom(' abc_-123 ')).toBe('abc_-123')
  })

  it('ignores a missing, repeated or oversized token', () => {
    expect(resetTokenFrom(undefined)).toBe('')
    expect(resetTokenFrom(['a', 'b'])).toBe('')
    expect(resetTokenFrom('x'.repeat(201))).toBe('')
  })
})
