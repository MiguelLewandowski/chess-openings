import { beforeEach, describe, expect, it } from 'vitest'
import { demoLine } from '@/components/chess/demo-line'
import { ChessWrapper } from '@/lib/chess'
import { coachComment } from '@/lib/coach-message'
import { coachVoice } from '@/lib/coach-voice'
import { messagesFor } from '@/i18n/messages'
import { useGameStore } from '@/store/GameStore'

// The landing's lesson goes one half-move at a time (the owner, 17/12/2026: "lance a lance das
// brancas e das pretas"): White's move with its comment, then Black's on the button, each with its
// own comment.
const line = demoLine(messagesFor('pt').home.demo.comments)
const store = () => useGameStore.getState()

describe('the landing lesson, one half-move at a time', () => {
  beforeEach(() => store().setupExercise(ChessWrapper.STARTING_FEN, line, { exerciseId: 'demo-watch', mode: 'watch' }))

  it("shows White's move, and Black does not answer by itself", () => {
    expect(store().handlePlayerMove('e2', 'e4')).toBe(true)
    expect(store()).toMatchObject({ currentNodeId: 'd1', status: 'waiting' })
    store().playNextMove()
    expect(store()).toMatchObject({ currentNodeId: 'd2', status: 'idle' })
  })

  it('steps every half-move with the button to the end of the line', () => {
    line.forEach((move) => {
      store().playNextMove()
      expect(store().currentNodeId).toBe(move.id)
    })
    expect(store().status).toBe('completed')
  })

  it.each(['pt', 'en', 'es'] as const)('has one short sentence for every move, in %s', (locale) => {
    for (const move of demoLine(messagesFor(locale).home.demo.comments)) {
      const { said } = coachVoice(coachComment(move) ?? '')
      expect(said, move.san).not.toBe('')
      expect(said.split(/\s+/).length, said).toBeLessThanOrEqual(25)
    }
  })
})
