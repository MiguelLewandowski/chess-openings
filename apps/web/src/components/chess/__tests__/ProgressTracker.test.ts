import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExerciseCompletion } from '@chess-openings/domain'
import { useGameStore, type ExerciseMove } from '@/store/GameStore'
import { readPendingReport, type KeyValueStorage } from '@/lib/pending-completion'

const completeExerciseAction = vi.fn()
vi.mock('@/app/actions/progress.actions', () => ({
  completeExerciseAction: (...args: unknown[]) => completeExerciseAction(...args),
}))

const { recordPracticeRun, retryRecording } = await import('@/components/chess/ProgressTracker')

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const LINE: ExerciseMove[] = [
  { id: 'm1', san: 'e4', fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', parentId: null, isOpponentResponse: false, coachInsights: null, visualMarkers: null },
]
const COMPLETION: ExerciseCompletion = { quality: 5, xpEarned: 15, intervalDays: 1, nextReview: '2026-12-15T00:00:00.000Z', pawn: null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

const store = () => useGameStore.getState()
const sentAttemptIds = () => completeExerciseAction.mock.calls.map((call) => call[2])

let storage: KeyValueStorage

// A finished practice run of exercise "ex" with one mistake.
function finishRun() {
  store().setupExercise(START, LINE, { exerciseId: 'ex' })
  store().handlePlayerMove('d2', 'd4')
  store().handlePlayerMove('e2', 'e4')
  expect(store().status).toBe('completed')
}

beforeEach(() => {
  const data = new Map<string, string>()
  storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) }
  vi.stubGlobal('window', { sessionStorage: storage, location: { reload: vi.fn() } })
  completeExerciseAction.mockReset()
})

afterEach(() => vi.unstubAllGlobals())

describe('the run id sent with the result', () => {
  it('is a UUID kept in the pending report and sent with the run', async () => {
    completeExerciseAction.mockResolvedValue(COMPLETION)
    finishRun()
    const run = recordPracticeRun('ex')
    expect(readPendingReport(storage, 'ex')?.attemptId).toMatch(UUID)
    await run

    expect(completeExerciseAction).toHaveBeenCalledWith(
      'ex',
      { mistakes: 1, pieceHints: 0, revealedMoves: 0, bestCombo: 1, missed: [{ move: 1, played: 'd4' }], helped: [], path: ['e4'], seconds: expect.any(Number) },
      expect.stringMatching(UUID),
    )
    expect(store().completionStatus).toBe('saved')
  })

  it('is the same on "Try again" after a failure', async () => {
    completeExerciseAction.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(COMPLETION)
    finishRun()
    await recordPracticeRun('ex')
    expect(store().completionStatus).toBe('failed')

    retryRecording()
    await vi.waitFor(() => expect(store().completionStatus).toBe('saved'))

    const [first, second] = sentAttemptIds()
    expect(first).toMatch(UUID)
    expect(second).toBe(first)
  })

  it('is the same after a reload resumes the pending run', async () => {
    completeExerciseAction.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(COMPLETION)
    finishRun()
    await recordPracticeRun('ex')

    // The reload: a fresh page sets the exercise up again and restores the stored report.
    const pending = readPendingReport(storage, 'ex')
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().resumeRun(pending!)
    await recordPracticeRun('ex')

    const [first, second] = sentAttemptIds()
    expect(first).toMatch(UUID)
    expect(second).toBe(first)
    expect(readPendingReport(storage, 'ex')).toBeNull()
  })

  it('goes with the same detail (moves missed, seconds) after a reload, however long it took', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 })
    try {
      completeExerciseAction.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(COMPLETION)
      store().setupExercise(START, LINE, { exerciseId: 'ex' })
      vi.setSystemTime(1_042_000)
      store().handlePlayerMove('d2', 'd4')
      store().handlePlayerMove('e2', 'e4')
      await recordPracticeRun('ex')

      vi.setSystemTime(9_000_000)
      const pending = readPendingReport(storage, 'ex')
      store().setupExercise(START, LINE, { exerciseId: 'ex' })
      store().resumeRun(pending!)
      await recordPracticeRun('ex')

      const [first, second] = completeExerciseAction.mock.calls.map((call) => call[1])
      expect(first).toMatchObject({ missed: [{ move: 1, played: 'd4' }], seconds: 42 })
      expect(second).toEqual(first)
    } finally {
      vi.useRealTimers()
    }
  })

  it('is new for the next run of the same exercise', async () => {
    completeExerciseAction.mockResolvedValue(COMPLETION)
    finishRun()
    await recordPracticeRun('ex')
    store().restartExercise()
    store().handlePlayerMove('e2', 'e4')
    await recordPracticeRun('ex')

    const [first, second] = sentAttemptIds()
    expect(second).toMatch(UUID)
    expect(second).not.toBe(first)
  })

  it('is created when an older pending report has none', async () => {
    completeExerciseAction.mockResolvedValue(COMPLETION)
    store().setupExercise(START, LINE, { exerciseId: 'ex' })
    store().resumeRun({ exerciseId: 'ex', mistakes: 0, pieceHints: 0, revealedMoves: 0 })
    await recordPracticeRun('ex')

    expect(sentAttemptIds()[0]).toMatch(UUID)
  })
})

describe('another reply seen once the run was recorded', () => {
  it('goes with the same run, as the line played from memory, and what it was worth stays', async () => {
    const reply: ExerciseMove = { id: 'm2', san: 'e5', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', parentId: 'm1', isOpponentResponse: true, coachInsights: null, visualMarkers: null }
    completeExerciseAction.mockResolvedValueOnce(COMPLETION).mockResolvedValueOnce({ ...COMPLETION, xpEarned: 0 })
    finishRun()
    await recordPracticeRun('ex')
    const { exerciseMoves, startNodeId, currentNodeId } = store()
    useGameStore.setState({ step: 'branch', aside: { step: 'recall', exerciseMoves, startNodeId, currentNodeId }, exerciseMoves: [...LINE, reply], currentNodeId: 'm2', shown: [['e4', 'e5']] })
    await recordPracticeRun('ex')

    expect(completeExerciseAction).toHaveBeenLastCalledWith('ex', expect.objectContaining({ path: ['e4'], shown: [['e4', 'e5']] }), sentAttemptIds()[0])
    expect(store()).toMatchObject({ completion: COMPLETION, completionStatus: 'saved', reported: 1 })
  })
})
