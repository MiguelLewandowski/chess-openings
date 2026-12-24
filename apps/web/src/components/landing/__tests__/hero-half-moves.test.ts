import { beforeEach, describe, expect, it } from 'vitest'
import { demoLine } from '@/components/chess/demo-line'
import { coachLine } from '@/lib/coach-message'
import { ChessWrapper } from '@/lib/chess'
import { practiceFeedback } from '@/lib/practice-feedback'
import { messagesFor } from '@/i18n/messages'
import { useGameStore } from '@/store/GameStore'

// The landing's lesson goes one half-move at a time (the owner, 17/12/2026: "lance a lance das
// brancas e das pretas"): White's move with its comment, then Black's on the next "next", each with
// its own comment. Set up as HeroLesson's LessonSession does it.
const comments = messagesFor('pt').home.demo.comments
const line = demoLine(comments)
const store = () => useGameStore.getState()
const said = () => store().comment
const feedback = () => {
  const s = store()
  return practiceFeedback({ status: s.status, mode: s.mode, guided: s.guided, pausedReplies: s.pausedReplies, hintLevel: s.hintLevel, currentNodeId: s.currentNodeId, moves: s.exerciseMoves })
}

describe('the landing lesson, one half-move at a time', () => {
  beforeEach(() => store().setupExercise(ChessWrapper.STARTING_FEN, line, { exerciseId: 'demo-watch', mode: 'watch', guided: true, pausedReplies: true }))

  it('opens on its own prompt, waiting for White', () => {
    expect(store().status).toBe('idle')
    expect(said()).toEqual(coachLine.copy('guidedStepStart'))
  })

  it('shows White\'s move played on the board with its comment, and Black does not answer by itself', () => {
    expect(store().handlePlayerMove('e2', 'e4')).toBe(true)
    expect(store().currentNodeId).toBe('d1')
    expect(store().status).toBe('idle')
    expect(said()).toEqual(coachLine.text(comments.e4))
    store().commitOpponentMove()
    expect(store().currentNodeId).toBe('d1')
  })

  it('brings Black\'s reply on "next", with its own comment', () => {
    store().handlePlayerMove('e2', 'e4')
    store().playNextMove()
    expect(store().currentNodeId).toBe('d2')
    expect(said()).toEqual(coachLine.text(comments.e5))
    expect(store().status).toBe('idle')
  })

  it('steps every half-move with "next" too, each with its comment, to the end of the line', () => {
    const expected = [comments.e4, comments.e5, comments.bc4, comments.nf6, comments.d3]
    expected.forEach((comment, i) => {
      store().playNextMove()
      expect(store().currentNodeId).toBe(`d${i + 1}`)
      expect(said()).toEqual(coachLine.text(comment))
    })
    expect(store().status).toBe('completed')
  })

  it('goes back one half-move with "previous", and stays there', () => {
    store().playNextMove()
    store().playNextMove()
    store().playNextMove()
    store().playPreviousMove()
    expect(store().currentNodeId).toBe('d2')
    expect(store().status).toBe('idle')
    expect(said()).toEqual(coachLine.text(comments.e5))
  })

  it('answers only a move off the line, never the line\'s own moves', () => {
    store().handlePlayerMove('e2', 'e4')
    expect(feedback()).toBeNull()
    store().playNextMove()
    expect(feedback()).toBeNull()
    expect(store().handlePlayerMove('a2', 'a3')).toBe(false)
    expect(feedback()).toBe('wrong')
  })

  it('keeps pacing on a restart', () => {
    store().playNextMove()
    store().restartExercise()
    expect(store().pausedReplies).toBe(true)
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('idle')
  })
})

describe('a guided line whose replies do not wait', () => {
  it('still lets the opponent answer by itself', () => {
    store().setupExercise(ChessWrapper.STARTING_FEN, line, { mode: 'watch', guided: true })
    expect(store().pausedReplies).toBe(false)
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('thinking')
    expect(said()).toEqual(coachLine.text(comments.e4))
  })

  it('ignores pausedReplies outside a guided demonstration', () => {
    store().setupExercise(ChessWrapper.STARTING_FEN, line, { mode: 'practice', pausedReplies: true })
    expect(store().pausedReplies).toBe(false)
    store().handlePlayerMove('e2', 'e4')
    expect(store().status).toBe('thinking')
  })
})
