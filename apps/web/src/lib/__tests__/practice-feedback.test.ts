import { describe, it, expect } from 'vitest'
import { coachWords, practiceFeedback } from '../practice-feedback'
import { coachLine } from '../coach-message'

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

describe('coachWords', () => {
  const said = coachLine.text('O peão do rei no centro.')
  const reply = coachLine.text('As pretas espelham.')

  it('should say only the comment when there is no move comment', () => {
    expect(coachWords({ comment: reply, moveComments: [] })).toEqual([reply])
  })

  it('should put the comment on the student move first and the reply after it', () => {
    expect(coachWords({ comment: reply, moveComments: [said] })).toEqual([said, reply])
  })

  it('should say the move comment once while the opponent is still thinking', () => {
    expect(coachWords({ comment: said, moveComments: [said] })).toEqual([said])
    expect(coachWords({ comment: coachLine.text('O peão do rei no centro.'), moveComments: [said] })).toEqual([said])
  })

  it('should keep the alternative notice and the book comment above the reply', () => {
    const notice = coachLine.move('alsoGood', 'e4', 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
    expect(coachWords({ comment: said, moveComments: [notice, said] })).toEqual([notice, said])
    expect(coachWords({ comment: reply, moveComments: [notice, said] })).toEqual([notice, said, reply])
  })

  it('should not repeat the generic end line under the closing words', () => {
    const done = coachLine.copy('lessonCompleted')
    expect(coachWords({ comment: done, moveComments: [] })).toEqual([done])
    expect(coachWords({ comment: done, moveComments: [said] })).toEqual([said])
  })
})
