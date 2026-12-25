import { redirect } from 'next/navigation'
import { describe, expect, it } from 'vitest'
import { answerOr } from '../server-action'

describe('answerOr', () => {
  it('gives the answer of the action', async () => {
    expect(await answerOr(Promise.resolve({ ok: true }), null)).toEqual({ ok: true })
  })

  it('gives the failure when the request did not go through', async () => {
    expect(await answerOr(Promise.reject(new TypeError('Failed to fetch')), { error: 'no answer' })).toEqual({ error: 'no answer' })
  })

  it('leaves a redirect to Next', async () => {
    const redirected = (async () => redirect('/painel'))()
    await expect(answerOr(redirected, null)).rejects.toThrow('NEXT_REDIRECT')
  })
})
