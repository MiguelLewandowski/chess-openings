import type { PracticeAttempt, PracticeDetail } from '@chess-openings/domain'

// A finished practice run whose result the server has not confirmed yet. It is kept in the
// tab's sessionStorage so that a reload (the way out of a page left behind by a new deploy)
// sends it again instead of making the student play the lesson over.
export interface PendingReport extends PracticeAttempt, PracticeDetail {
  exerciseId: string
  // Names the run, so the server records it once however many times it is sent. Absent in a
  // report saved by an older deploy.
  attemptId?: string
}

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// Why the last attempt to record the result failed. "stale" is a page from another deploy,
// whose Server Action no longer exists: only a reload fixes it.
export type CompletionFailure = { reason: 'stale' | 'error'; count: number }

export const COMPLETION_TIMEOUT_MS = 10_000

const keyFor = (exerciseId: string) => `casa-philidor:pending-practice:${exerciseId}`

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0

// The two lists were written by this page's store; storage can only have been damaged. A bad one is
// dropped: the run still counts without it.
const isMoveList = (value: unknown, field: 'played' | 'help'): boolean =>
  Array.isArray(value) && value.every((item) => typeof item === 'object' && item !== null && isCount(item.move) && typeof item[field] === 'string')

export const isPath = (value: unknown): value is string[] => Array.isArray(value) && value.every((san) => typeof san === 'string')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isAttemptId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value)

// A random UUID v4. crypto.randomUUID exists only in secure contexts (https, localhost); a page
// opened over plain http on the network still has getRandomValues.
export function newAttemptId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

// Storage can be missing (server) or throw (private mode, quota): losing the safety net is
// better than breaking the result screen.
export function savePendingReport(storage: KeyValueStorage | null, report: PendingReport): void {
  try {
    storage?.setItem(keyFor(report.exerciseId), JSON.stringify(report))
  } catch {
    // ignore
  }
}

export function readPendingRaw(storage: KeyValueStorage | null, exerciseId: string): string | null {
  try {
    return storage?.getItem(keyFor(exerciseId)) ?? null
  } catch {
    return null
  }
}

export function parsePendingReport(raw: string | null, exerciseId: string): PendingReport | null {
  if (!raw) return null
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof value !== 'object' || value === null) return null
  const { exerciseId: id, mistakes, pieceHints, revealedMoves, attemptId, bestCombo, missed, helped, seconds, path, shown } = value as Record<string, unknown>
  if (id !== exerciseId || !isCount(mistakes) || !isCount(pieceHints) || !isCount(revealedMoves)) return null
  return {
    exerciseId,
    mistakes,
    pieceHints,
    revealedMoves,
    ...(isCount(bestCombo) ? { bestCombo } : {}),
    ...(isMoveList(missed, 'played') ? { missed: missed as PracticeDetail['missed'] } : {}),
    ...(isMoveList(helped, 'help') ? { helped: helped as PracticeDetail['helped'] } : {}),
    ...(isCount(seconds) ? { seconds } : {}),
    ...(isPath(path) ? { path } : {}),
    ...(Array.isArray(shown) && shown.every(isPath) ? { shown } : {}),
    ...(isAttemptId(attemptId) ? { attemptId } : {}),
  }
}

export function readPendingReport(storage: KeyValueStorage | null, exerciseId: string): PendingReport | null {
  return parsePendingReport(readPendingRaw(storage, exerciseId), exerciseId)
}

// Reads until something is found, then keeps returning it: a page that resumed a pending run
// stays on it after the report is saved and leaves storage.
export function latchedReader(read: () => string | null): () => string | null {
  let found: string | null = null
  return () => (found ??= read())
}

export function clearPendingReport(storage: KeyValueStorage | null, exerciseId: string): void {
  try {
    storage?.removeItem(keyFor(exerciseId))
  } catch {
    // ignore
  }
}

// Next.js throws UnrecognizedActionError ('Server Action "…" was not found on the server') on
// the client when the page was built by another deploy; the server logs "older or newer
// deployment".
export function isStaleDeploymentError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return error.name === 'UnrecognizedActionError' || /Server Action|older or newer deployment/i.test(error.message)
}

// What "Try again" does: one plain resend after an ordinary failure; a reload when the page is
// from another deploy or the resend failed too (the pending report makes the reload resend).
export function retryStep(failure: CompletionFailure): 'resend' | 'reload' {
  return failure.reason === 'stale' || failure.count >= 2 ? 'reload' : 'resend'
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

export function browserSessionStorage(): KeyValueStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}
