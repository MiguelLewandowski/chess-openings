import { describe, expect, it } from 'vitest'
import { closingInvite, lessonIdeas } from '@/lib/lesson-closing'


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

describe('closingInvite', () => {
  it('invites to one thing at a time, the one that serves most first', () => {
    expect(closingInvite({ play: true, account: true, quick: true, email: true })).toBe('email')
    expect(closingInvite({ play: true, quick: true, email: false })).toBe('quick')
    expect(closingInvite({ play: true, account: true })).toBe('account')
    expect(closingInvite({ play: true })).toBe('play')
    expect(closingInvite({})).toBeNull()
  })
})
