import { isRunOver, parseRun, type ChallengeRun, type VisualMarkers } from '@chess-openings/domain'
import type { Drawing, Ink } from './board/drawing'
import type { Square } from './board/squares'
import type { ShutSquare } from './challenge-proof'
import { newAttemptId, type KeyValueStorage } from './pending-completion'

// Where the student is in a lesson of challenges, kept in this tab until the server has the
// result: a reload comes back to the same challenge, or sends a finished lesson again under the
// same id, which the server counts once.
export interface KeptRun {
  attemptId: string
  run: ChallengeRun
  // By place in the lesson: how each answered challenge was left, for who looks back at it.
  seen: (Seen | null)[]
}

// The board and the words an answered challenge ended with.
export interface Seen {
  fen: string
  lastMove: [string, string] | null
  said: string
  title?: string
  proof?: string
  where?: string
  shut?: ShutSquare[]
}

const isSeen = (value: unknown): value is Seen => {
  if (typeof value !== 'object' || value === null) return false
  const { fen, said, lastMove, shut } = value as Record<string, unknown>
  return typeof fen === 'string' && typeof said === 'string' && (lastMove === null || Array.isArray(lastMove)) && (shut === undefined || Array.isArray(shut))
}

const keyFor = (exerciseId: string) => `casa-philidor:challenge-run:${exerciseId}`

export const newRun = (run: ChallengeRun): KeptRun => ({ attemptId: newAttemptId(), run, seen: run.results.map(() => null) })

export function saveKeptRun(storage: KeyValueStorage | null, exerciseId: string, kept: KeptRun): void {
  try {
    storage?.setItem(keyFor(exerciseId), JSON.stringify(kept))
  } catch {
    // Storage full or blocked: the lesson goes on, and a reload starts it over.
  }
}

export function readKeptRun(storage: KeyValueStorage | null, exerciseId: string, count: number): KeptRun | null {
  try {
    const value: unknown = JSON.parse(storage?.getItem(keyFor(exerciseId)) ?? 'null')
    if (typeof value !== 'object' || value === null) return null
    const { attemptId, run, seen } = value as Record<string, unknown>
    const read = parseRun(run, count)
    return read && typeof attemptId === 'string' ? { attemptId, run: read, seen: read.results.map((_, i) => (Array.isArray(seen) && isSeen(seen[i]) ? seen[i] : null)) } : null
  } catch {
    return null
  }
}

export function clearKeptRun(storage: KeyValueStorage | null, exerciseId: string): void {
  try {
    storage?.removeItem(keyFor(exerciseId))
  } catch {
    // ignore
  }
}

export type MarkState = 'empty' | 'now' | 'clean' | 'helped'

// The ink marks at the top of the page, one per challenge of the lesson.
export function runMarks(run: ChallengeRun): MarkState[] {
  const now = isRunOver(run) || run.solved ? -1 : run.order[run.at]
  return run.results.map((result, i) => {
    if (i === now) return 'now'
    return result === null ? 'empty' : result === 'clean' ? 'clean' : 'helped'
  })
}

const INKS: Record<string, Ink> = { G: 'green', R: 'red', B: 'blue', Y: 'yellow' }

// The author's marks, as the PGN writes them: "Ga1a8" is an arrow, "Gg8" a circle.
export function markDrawings(marks: VisualMarkers | null): Drawing[] {
  return [...(marks?.arrows ?? []), ...(marks?.circles ?? [])].flatMap((mark) => {
    const read = /^([GRBY]?)([a-h][1-8])([a-h][1-8])?$/.exec(mark)
    if (!read) return []
    const [, ink, from, to] = read
    return [{ from: from as Square, ...(to && { to: to as Square }), ink: INKS[ink] ?? 'green' }]
  })
}
