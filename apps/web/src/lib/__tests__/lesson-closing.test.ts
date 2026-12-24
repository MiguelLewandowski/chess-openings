import { describe, expect, it } from 'vitest'
import type { ExerciseMove } from '@/store/GameStore'
import { closingInvite, lessonIdeas, moveToKeep } from '@/lib/lesson-closing'

const move = (id: string, parentId: string | null, san: string, isOpponentResponse = false) =>
  ({ id, parentId, san, fen: `fen-${id}`, isOpponentResponse, isMainLine: true }) as unknown as ExerciseMove
const line = [move('1', null, 'e4'), move('2', '1', 'e5', true), move('3', '2', 'Bc4'), move('4', '3', 'Nf6', true), move('5', '4', 'd3')]

describe('lessonIdeas', () => {
  it('keeps the first sentence of the plan and one reason per move, the plan apart', () => {
    const { idea, plan, reasons } = lessonIdeas([
      { fen: 'a', coachInsights: { comment: 'Ocupa o centro. E abre o bispo.' } },
      { fen: 'b', coachInsights: { comment: 'Defende e4. Plano: rocar pequeno. Depois, atacar.' } },
    ] as never)
    expect(idea).toBe('rocar pequeno.')
    expect(plan).toBe('rocar pequeno. Depois, atacar.')
    expect(reasons).toEqual({ a: 'Ocupa o centro.', b: 'Defende e4.' })
  })

  it('has no idea for a lesson without a plan', () => {
    expect(lessonIdeas([{ fen: 'a', coachInsights: { comment: 'Ocupa o centro.' } }] as never).idea).toBeNull()
  })
})

describe('moveToKeep', () => {
  it('is the first move missed, else the first one shown', () => {
    expect(moveToKeep(line, { missed: [{ move: 2 }, { move: 3 }], helped: [] })?.san).toBe('Bc4')
    expect(moveToKeep(line, { missed: [], helped: [{ move: 1, help: 'piece' }, { move: 3, help: 'answer' }] })?.san).toBe('d3')
    expect(moveToKeep(line, { missed: [], helped: [] })).toBeNull()
  })
})

describe('closingInvite', () => {
  it('invites to one thing at a time, the one that serves most first', () => {
    expect(closingInvite({ play: true, account: true, quick: true, email: true })).toBe('email')
    expect(closingInvite({ play: true, quick: true, email: false })).toBe('quick')
    expect(closingInvite({ play: true, account: true })).toBe('account')
    expect(closingInvite({ play: true })).toBe('play')
    expect(closingInvite({})).toBeNull()
  })
})
