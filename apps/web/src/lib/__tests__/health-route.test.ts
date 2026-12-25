import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/saude/route'

afterEach(() => vi.unstubAllGlobals())

const answer = async (health: () => Promise<Response>) => {
  vi.stubGlobal('fetch', vi.fn(health))
  const response = await GET()
  return { status: response.status, text: await response.text(), cache: response.headers.get('cache-control') }
}

describe('/saude', () => {
  it('says the site is up when the API and its database answer', async () => {
    expect(await answer(async () => Response.json({ status: 'ok' }))).toEqual({ status: 200, text: 'no ar', cache: 'no-store' })
  })

  it('answers 503, without the reason, when the API says the database is out or does not answer', async () => {
    const down = { status: 503, text: 'fora do ar', cache: 'no-store' }
    expect(await answer(async () => Response.json({ message: 'Database unreachable' }, { status: 503 }))).toEqual(down)
    expect(await answer(async () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.1:3001')))).toEqual(down)
  })
})
