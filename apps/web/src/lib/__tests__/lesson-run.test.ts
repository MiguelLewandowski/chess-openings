import { describe, expect, it } from 'vitest'
import { clearRun, readRun, saveRun, type LessonRun } from '@/lib/lesson-run'
import type { KeyValueStorage } from '@/lib/pending-completion'

function memory(): KeyValueStorage {
  const data = new Map<string, string>()
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
}

const HOUR = 60 * 60 * 1000
const run: LessonRun = {
  exerciseId: 'ex',
  step: 'recall',
  path: ['e4', 'e5'],
  way: ['e4', 'e5', 'Nf3'],
  after: 'review',
  mistakes: 1,
  pieceHints: 0,
  revealedMoves: 0,
  missed: [{ move: 2, played: 'd4' }],
  helped: [],
  combo: 0,
  bestCombo: 1,
  hintLevel: 1,
  startedAt: 1_000,
  attemptId: '3f2b8c1e-6d4a-4f7b-9a1c-2e5d8b7f0a11',
  completion: null,
}

describe('the run kept in the tab', () => {
  it('comes back as it was left, one per exercise', () => {
    const storage = memory()
    saveRun(storage, run)
    expect(readRun(storage, 'ex', 1_000 + HOUR)).toEqual(run)
    expect(readRun(storage, 'other', 1_000 + HOUR)).toBeNull()
    clearRun(storage, 'ex')
    expect(readRun(storage, 'ex', 1_000 + HOUR)).toBeNull()
  })

  it("is not another day's", () => {
    const storage = memory()
    saveRun(storage, run)
    expect(readRun(storage, 'ex', 1_000 + 13 * HOUR)).toBeNull()
  })

  it('is dropped when it cannot be read', () => {
    const storage = memory()
    for (const raw of ['{', '[]', 'null', JSON.stringify({ ...run, path: undefined }), JSON.stringify({ ...run, step: 'open' })]) {
      storage.setItem('casa-philidor:lesson-run:ex', raw)
      expect(readRun(storage, 'ex', 2_000)).toBeNull()
    }
  })
})
