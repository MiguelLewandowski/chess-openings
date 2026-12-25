import { describe, expect, it } from 'vitest'
import { offerAnswers, parseMoveFacts, type AnswerCandidate } from '../RepertoireAnswer'

const move = (san: string, over: Partial<AnswerCandidate> = {}): AnswerCandidate => ({ san, share: 0.1, loss: 0, taught: null, setup: false, joins: false, ...over })
const offered = (...candidates: AnswerCandidate[]) => offerAnswers(candidates).map(({ san }) => san)

describe('offerAnswers', () => {
  it('should offer the three most played among the good ones', () => {
    expect(offered(move('Nf6', { share: 0.11 }), move('d5', { share: 0.55 }), move('e6', { share: 0.09 }), move('c6', { share: 0.03 }), move('e5', { share: 0.08, loss: 0.9 }))).toEqual(['d5', 'Nf6', 'e6'])
  })

  it('should leave out what costs more than 0.3, what nobody evaluated and what hardly anybody plays', () => {
    expect(offered(move('d5'), move('f5', { loss: 0.31 }), move('b6', { loss: null }), move('a6', { share: 0.01 }))).toEqual(['d5'])
  })

  it('should put first the move of a lesson, then what fits what the student plays', () => {
    expect(offered(move('d5', { share: 0.55 }), move('e6', { joins: true }), move('Nf6', { taught: 'open', share: 0.02 }))).toEqual(['Nf6', 'e6', 'd5'])
  })

  it('should let the move of the student own setup cost up to 0.5', () => {
    expect(offered(move('e4'), move('Bf4', { setup: true, loss: 0.5 }), move('Bg5', { setup: true, loss: 0.51 }))).toEqual(['Bf4', 'e4'])
  })

  it('should never offer only what is for sale', () => {
    const paid = ['a', 'b', 'c'].map((san) => move(san, { taught: 'locked' }))
    expect(offered(...paid, move('d5'))).toEqual(['a', 'b', 'd5'])
    expect(offered(...paid)).toEqual([])
    expect(offered(paid[0], move('d5'))).toEqual(['a', 'd5'])
  })
})

describe('parseMoveFacts', () => {
  it('should read what is complete and refuse the rest', () => {
    const facts = [{ kind: 'claims-center' }, { kind: 'guards', square: 'e4' }, { kind: 'attacks', piece: 'b', square: 'f4' }]
    expect(parseMoveFacts(facts)).toEqual(facts)
    for (const bad of [null, {}, [{ kind: 'wins' }], [{ kind: 'guards' }], [{ kind: 'guards', square: 'i9' }], [{ kind: 'develops', piece: 'k' }], [{ kind: 'toString' }]]) {
      expect(parseMoveFacts(bad)).toBeNull()
    }
  })
})
