import { describe, expect, it, vi } from 'vitest'
import {
  clearPendingReport,
  isStaleDeploymentError,
  latchedReader,
  readPendingReport,
  retryStep,
  savePendingReport,
  withTimeout,
  type KeyValueStorage,
} from '@/lib/pending-completion'

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const report = { exerciseId: 'ex-1', mistakes: 2, pieceHints: 1, revealedMoves: 0 }

describe('pending practice report', () => {
  it('keeps the report until it is cleared', () => {
    const storage = memoryStorage()
    savePendingReport(storage, report)
    expect(readPendingReport(storage, 'ex-1')).toEqual(report)

    clearPendingReport(storage, 'ex-1')
    expect(readPendingReport(storage, 'ex-1')).toBeNull()
  })

  it('keeps one report per exercise', () => {
    const storage = memoryStorage()
    savePendingReport(storage, report)
    savePendingReport(storage, { ...report, exerciseId: 'ex-2', mistakes: 0 })
    expect(readPendingReport(storage, 'ex-1')?.mistakes).toBe(2)
    expect(readPendingReport(storage, 'ex-2')?.mistakes).toBe(0)
    expect(readPendingReport(storage, 'ex-3')).toBeNull()
  })

  it('ignores a damaged or foreign entry instead of resending it', () => {
    const storage = memoryStorage()
    savePendingReport(storage, report)
    const [key] = [...storage.data.keys()]
    storage.setItem(key, '{not json')
    expect(readPendingReport(storage, 'ex-1')).toBeNull()
    storage.setItem(key, JSON.stringify({ ...report, mistakes: -1 }))
    expect(readPendingReport(storage, 'ex-1')).toBeNull()
    storage.setItem(key, JSON.stringify({ ...report, exerciseId: 'other' }))
    expect(readPendingReport(storage, 'ex-1')).toBeNull()
  })

  it('works without storage (private mode, server)', () => {
    expect(() => savePendingReport(null, report)).not.toThrow()
    expect(readPendingReport(null, 'ex-1')).toBeNull()
    const throwing: KeyValueStorage = {
      getItem: () => { throw new Error('denied') },
      setItem: () => { throw new Error('quota') },
      removeItem: () => { throw new Error('denied') },
    }
    expect(() => savePendingReport(throwing, report)).not.toThrow()
    expect(readPendingReport(throwing, 'ex-1')).toBeNull()
    expect(() => clearPendingReport(throwing, 'ex-1')).not.toThrow()
  })
})

describe('isStaleDeploymentError', () => {
  it('recognizes an action from an older or newer deployment', () => {
    const unrecognized = new Error('Server Action "7f3a" was not found on the server. \nRead more: https://nextjs.org/docs/messages/failed-to-find-server-action')
    unrecognized.name = 'UnrecognizedActionError'
    expect(isStaleDeploymentError(unrecognized)).toBe(true)
    expect(isStaleDeploymentError(new Error('Failed to find Server Action "x". This request might be from an older or newer deployment.'))).toBe(true)
  })

  it('does not take a network or API failure for a stale page', () => {
    expect(isStaleDeploymentError(new Error('Failed to fetch'))).toBe(false)
    expect(isStaleDeploymentError(new Error('An unexpected response was received from the server.'))).toBe(false)
    expect(isStaleDeploymentError('boom')).toBe(false)
    expect(isStaleDeploymentError(null)).toBe(false)
  })
})

describe('retryStep', () => {
  it('resends once after an ordinary failure', () => {
    expect(retryStep({ reason: 'error', count: 1 })).toBe('resend')
  })

  it('reloads the page when the resend failed too', () => {
    expect(retryStep({ reason: 'error', count: 2 })).toBe('reload')
  })

  it('reloads right away when the page is from another deployment', () => {
    expect(retryStep({ reason: 'stale', count: 1 })).toBe('reload')
  })
})

describe('withTimeout', () => {
  it('passes the answer through when it arrives in time', async () => {
    await expect(withTimeout(Promise.resolve(42), 1000)).resolves.toBe(42)
  })

  it('fails when the answer takes too long', async () => {
    vi.useFakeTimers()
    const late = withTimeout(new Promise(() => {}), 10_000)
    vi.advanceTimersByTime(10_000)
    await expect(late).rejects.toThrow(/timed out/i)
    vi.useRealTimers()
  })
})

describe('latchedReader', () => {
  it('keeps the first report it finds, even after storage is cleared', () => {
    let stored: string | null = null
    const read = latchedReader(() => stored)
    expect(read()).toBeNull()
    stored = 'report'
    expect(read()).toBe('report')
    stored = null
    expect(read()).toBe('report')
  })
})
