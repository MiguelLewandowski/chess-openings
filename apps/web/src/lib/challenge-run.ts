import { isRunOver, parseRun, type ChallengeRun, type VisualMarkers } from '@chess-openings/domain'
import type { Drawing, Ink } from './board/drawing'
import type { Square } from './board/squares'
import { newAttemptId, type KeyValueStorage } from './pending-completion'

// Where the student is in a lesson of challenges, kept in this tab until the server has the
// result: a reload comes back to the same challenge, or sends a finished lesson again under the
// same id, which the server counts once.
export interface KeptRun {
  attemptId: string
  run: ChallengeRun
}

const keyFor = (exerciseId: string) => `casa-philidor:challenge-run:${exerciseId}`

export const newRun = (run: ChallengeRun): KeptRun => ({ attemptId: newAttemptId(), run })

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
    const { attemptId, run } = value as Record<string, unknown>
    const read = parseRun(run, count)
    return read && typeof attemptId === 'string' ? { attemptId, run: read } : null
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
