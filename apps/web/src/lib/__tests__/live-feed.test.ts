import { describe, expect, it } from 'vitest'
import { liveFeedUrl } from '@/lib/live-feed'

describe('liveFeedUrl', () => {
  it('derives a secure socket on the API host from an https API_URL', () => {
    expect(liveFeedUrl({ API_URL: 'https://api.example.com/api', NODE_ENV: 'production' })).toBe('wss://api.example.com/live')
  })

  it('derives a plain socket from an http API_URL, keeping the port', () => {
    expect(liveFeedUrl({ API_URL: 'http://localhost:3001/api', NODE_ENV: 'development' })).toBe('ws://localhost:3001/live')
  })

  it('prefers an explicit LIVE_WS_URL', () => {
    expect(
      liveFeedUrl({ LIVE_WS_URL: 'wss://live.example.com/live', API_URL: 'https://api.example.com/api', NODE_ENV: 'production' }),
    ).toBe('wss://live.example.com/live')
  })

  it('falls back to the local API in development', () => {
    expect(liveFeedUrl({ NODE_ENV: 'development' })).toBe('ws://localhost:3001/live')
  })

  it('gives no address in production when the browser could not reach it', () => {
    expect(liveFeedUrl({ NODE_ENV: 'production' })).toBeNull()
    expect(liveFeedUrl({ API_URL: 'http://api.railway.internal:8080/api', NODE_ENV: 'production' })).toBeNull()
    expect(liveFeedUrl({ API_URL: 'not a url', NODE_ENV: 'production' })).toBeNull()
  })
})
