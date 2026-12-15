import { describe, it, expect } from 'vitest'
import { practiceFeedback } from '../practice-feedback'

const moves = [
  { id: 'w1', parentId: null, isOpponentResponse: true },
  { id: 'b1', parentId: 'w1', isOpponentResponse: false },
  { id: 'w2', parentId: 'b1', isOpponentResponse: true },
]

const base = { mode: 'practice' as const, hintLevel: 0 as const, moves }

describe('practiceFeedback', () => {
  it('should say nothing during the demonstration', () => {
    expect(practiceFeedback({ ...base, mode: 'watch', status: 'idle', currentNodeId: 'w1' })).toBeNull()
  })

  it('should answer the moves of a guided demonstration like a practice', () => {
    expect(practiceFeedback({ ...base, mode: 'watch', guided: true, status: 'error', currentNodeId: 'w1' })).toBe('wrong')
    expect(practiceFeedback({ ...base, mode: 'watch', guided: true, status: 'thinking', currentNodeId: 'b1' })).toBe('correct')
  })

  it('should wait for the opponent at the start of the run', () => {
    expect(practiceFeedback({ ...base, status: 'thinking', currentNodeId: null })).toBe('opponent')
  })

  it('should ask for the first move without praising anything yet', () => {
    expect(practiceFeedback({ ...base, status: 'idle', currentNodeId: 'w1' })).toBe('turn')
  })

  it('should mark a wrong move', () => {
    expect(practiceFeedback({ ...base, status: 'error', currentNodeId: 'w1' })).toBe('wrong')
  })

  it('should confirm the move the student just played while the opponent thinks', () => {
    expect(practiceFeedback({ ...base, status: 'thinking', currentNodeId: 'b1' })).toBe('correct')
  })

  it('should keep the confirmation once the opponent has replied', () => {
    expect(practiceFeedback({ ...base, status: 'idle', currentNodeId: 'w2' })).toBe('correct')
  })

  it('should not praise while a hint is on screen', () => {
    expect(practiceFeedback({ ...base, status: 'idle', currentNodeId: 'w2', hintLevel: 1 })).toBe('turn')
  })

  it('should report the end of the run', () => {
    expect(practiceFeedback({ ...base, status: 'completed', currentNodeId: 'w2' })).toBe('done')
  })
})
