import { beforeEach, describe, expect, it, vi } from 'vitest'

const NOW = 1_800_000_000_000
const missing = Object.assign(new Error('Failed to load chunk /_next/static/chunks/a.js'), { name: 'ChunkLoadError' })

let kept: Map<string, string>
let reload: ReturnType<typeof vi.fn>
let beacon: ReturnType<typeof vi.fn>
let lib: typeof import('../browser-errors')

const sent = () => beacon.mock.calls.map(([, body]) => JSON.parse(body as string) as { kind: string; message: string; stack: string; pathname: string })

beforeEach(async () => {
  kept = new Map()
  reload = vi.fn()
  beacon = vi.fn(() => true)
  vi.useFakeTimers({ now: NOW })
  vi.stubGlobal('location', { pathname: '/painel', reload })
  vi.stubGlobal('navigator', { onLine: true, sendBeacon: beacon })
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) })
  // The page starts anew: what it already told is forgotten.
  vi.resetModules()
  lib = await import('../browser-errors')
})

describe('a file gone after a deploy', () => {
  it('reloads the page once and is told only if it fails again', () => {
    lib.onWindowError(missing)
    expect(beacon).not.toHaveBeenCalled()

    expect(lib.reloadForMissingFile(missing)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(5_000)
    expect(lib.reloadForMissingFile(missing)).toBe(false)
    lib.onWindowError(missing)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sent()).toMatchObject([{ kind: 'ChunkLoadError' }])
  })

  it('reloads again at the next deploy', () => {
    lib.reloadForMissingFile(missing)
    vi.advanceTimersByTime(3_600_000)
    expect(lib.reloadForMissingFile(missing)).toBe(true)
  })

  it('does not reload without a connection, nor when it cannot remember that it did', () => {
    vi.stubGlobal('navigator', { onLine: false, sendBeacon: beacon })
    expect(lib.reloadForMissingFile(missing)).toBe(false)
    vi.stubGlobal('navigator', { onLine: true, sendBeacon: beacon })
    vi.stubGlobal('sessionStorage', undefined)
    expect(lib.reloadForMissingFile(missing)).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('is nothing like any other error', () => {
    expect(lib.reloadForMissingFile(new TypeError('x is undefined'))).toBe(false)
  })
})

describe('tellServer', () => {
  it('tells each error once, and five at most', () => {
    for (let i = 0; i < 3; i++) lib.tellServer(new TypeError('the same'))
    expect(sent()).toMatchObject([{ pathname: '/painel', kind: 'TypeError', message: 'the same' }])
    for (let i = 0; i < 20; i++) lib.tellServer(new Error(`other ${i}`))
    expect(beacon).toHaveBeenCalledTimes(5)
  })

  it('leaves out what the server already told and what happens offline', () => {
    lib.tellServer(Object.assign(new Error('An error occurred in the Server Components render.'), { digest: '123' }))
    vi.stubGlobal('navigator', { onLine: false, sendBeacon: beacon })
    lib.tellServer(new Error('Load failed'))
    expect(beacon).not.toHaveBeenCalled()
  })

  it('says where an error without a stack came from', () => {
    lib.onWindowError('Script failed', 'at https://site.example/_next/a.js:1:2')
    expect(sent()).toMatchObject([{ kind: 'Error', message: 'Script failed', stack: 'at https://site.example/_next/a.js:1:2' }])
  })
})
