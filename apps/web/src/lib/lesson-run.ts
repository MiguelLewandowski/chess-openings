import type { ExerciseCompletion } from '@chess-openings/domain'
import type { GameState, HintLevel } from '@/store/GameStore'
import { isPath, parsePendingReport, type KeyValueStorage, type PendingReport } from './pending-completion'

// Where the student is in a lesson, kept in this tab after every move so that a reload comes back to
// the same move with what the run already cost. The moves are kept as they are written, because the
// ids change whenever the lesson is edited.
export interface LessonRun extends PendingReport {
  step: 'play' | 'branch' | 'recall'
  path: string[]
  // From memory: the whole line that was asked, and why (see GameStore.after).
  way?: string[]
  after?: GameState['after']
  combo: number
  hintLevel: HintLevel
  startedAt: number
  // The server's answer, once the run is recorded: the reload shows the same end and records nothing.
  completion: ExerciseCompletion | null
}

// A run left open for longer than this is another day's: the lesson opens as if it had not begun.
const RUN_LIFE_MS = 12 * 60 * 60 * 1000

const keyFor = (exerciseId: string) => `casa-philidor:lesson-run:${exerciseId}`

export function saveRun(storage: KeyValueStorage | null, run: LessonRun): void {
  try {
    storage?.setItem(keyFor(run.exerciseId), JSON.stringify(run))
  } catch {
    // Storage full or blocked: the lesson goes on, and a reload starts it over.
  }
}

export function clearRun(storage: KeyValueStorage | null, exerciseId: string): void {
  try {
    storage?.removeItem(keyFor(exerciseId))
  } catch {
    // ignore
  }
}

export function readRun(storage: KeyValueStorage | null, exerciseId: string, now: number): LessonRun | null {
  let raw: string | null = null
  try {
    raw = storage?.getItem(keyFor(exerciseId)) ?? null
  } catch {
    return null
  }
  const report = parsePendingReport(raw, exerciseId)
  if (!raw || !report?.path) return null
  const { step, way, after, combo, hintLevel, startedAt, completion } = JSON.parse(raw) as Partial<LessonRun>
  if ((step !== 'play' && step !== 'branch' && step !== 'recall') || typeof startedAt !== 'number' || now - startedAt > RUN_LIFE_MS) return null
  return {
    ...report,
    path: report.path,
    step,
    ...(isPath(way) && { way }),
    after: after === 'known' || after === 'review' ? after : null,
    combo: typeof combo === 'number' ? combo : 0,
    hintLevel: hintLevel === 1 || hintLevel === 2 ? hintLevel : 0,
    startedAt,
    completion: completion ?? null,
  }
}

// Whether the browser put this very page back (a reload, or the back button after leaving the app).
// A recorded end is only for that: whoever opens the lesson again wants the lesson.
export function pageCameBack(): boolean {
  const [entry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  return Boolean(entry) && entry.type !== 'navigate' && new URL(entry.name).pathname === window.location.pathname
}

// A reader that asks once and keeps the answer: the lesson goes on writing over what it read.
export function readOnce<T>(read: () => T): () => T {
  let kept: { value: T } | null = null
  return () => (kept ??= { value: read() }).value
}
