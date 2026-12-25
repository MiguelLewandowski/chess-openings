import { describe, expect, it } from 'vitest'
import { closingInvite, lessonIdeas, mateWords } from '@/lib/lesson-closing'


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

describe('mateWords', () => {
  const said = (comment: string) => mateWords({ coachInsights: { comment } } as never)

  it('says why it is mate, without repeating that it is', () => {
    expect(said('Xeque-mate! Os próprios peões pretos prendem o rei.')).toBe('Os próprios peões pretos prendem o rei.')
    expect(said('Mate: uma torre fecha a 7ª e a outra dá o xeque na 8ª.')).toBe('Uma torre fecha a 7ª e a outra dá o xeque na 8ª.')
    expect(said('Mate, com a dama protegida pelo rei.')).toBe('Com a dama protegida pelo rei.')
  })

  it('keeps a mate that has a name, and what follows it', () => {
    expect(said('Mate do louco! A diagonal até o rei branco estava vazia.')).toBe('Mate do louco! A diagonal até o rei branco estava vazia.')
  })

  it('has nothing to add when the author only said that it is mate', () => {
    expect(said('Mate.')).toBeNull()
    expect(mateWords({ coachInsights: null } as never)).toBeNull()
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
