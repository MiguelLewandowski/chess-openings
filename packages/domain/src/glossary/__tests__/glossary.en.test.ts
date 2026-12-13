import { describe, it, expect } from 'vitest'
import { GLOSSARY } from '../glossary'
import { segmentByGlossary } from '../segmentByGlossary'

const EN = GLOSSARY.en
const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-\s]+/g, ' ')

// Readable form of the segments: terms in brackets with their id.
const marked = (text: string) =>
  segmentByGlossary(text, EN)
    .map((s) => (s.kind === 'term' ? `[${s.text}|${s.termId}]` : s.text))
    .join('')

describe('GLOSSARY.en', () => {
  it('has between 60 and 90 concepts', () => {
    expect(EN.length).toBeGreaterThanOrEqual(60)
    expect(EN.length).toBeLessThanOrEqual(90)
  })

  it('has exactly the Portuguese ids, in the same order', () => {
    const ids = EN.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(GLOSSARY.pt.map((t) => t.id))
  })

  it('never gives the same written form to two concepts', () => {
    const owner = new Map<string, string>()
    for (const term of EN) {
      for (const form of term.forms) {
        const key = fold(form)
        expect(owner.get(key), `"${form}" is in ${owner.get(key)} and ${term.id}`).toBeUndefined()
        owner.set(key, term.id)
      }
    }
  })

  it('recognizes the name of every concept as that concept', () => {
    for (const term of EN) {
      expect(segmentByGlossary(term.term, EN), term.id).toEqual([{ kind: 'term', text: term.term, termId: term.id }])
    }
  })

  it('keeps every definition short: one or two sentences, ending in a period', () => {
    for (const term of EN) {
      expect(term.definition.length, term.id).toBeGreaterThan(20)
      expect(term.definition.length, term.id).toBeLessThanOrEqual(230)
      expect(term.definition, term.id).toMatch(/\.$/)
      // Sentence ends, not counting the dots of move numbers.
      const sentences = term.definition.match(/[.!?](\s|$)/g) ?? []
      expect(sentences.length, term.id).toBeLessThanOrEqual(2)
    }
  })
})

// Comments as an English opening lesson would write them.
describe('segmentByGlossary on English lesson comments', () => {
  it('marks the pin and leaves the squares alone', () => {
    expect(marked('The bishop pins the knight on f6 to the queen.')).toBe(
      'The bishop [pins|pin] the knight on f6 to the queen.',
    )
  })

  it('marks kingside castling as one concept, and the center', () => {
    expect(marked('Black castles kingside and fights for the center.')).toBe(
      'Black [castles kingside|kingside-castling] and fights for the [center|center].',
    )
  })

  it('reads "in exchange" as "in return", and still marks development', () => {
    expect(marked('In exchange, Black gets a big lead in development.')).toBe(
      'In exchange, Black gets a big lead in [development|development].',
    )
  })

  it('marks an exchange of pieces as a trade, but winning the exchange as the rook for a minor piece', () => {
    expect(marked('After the exchange on d5, White can win the exchange with Nc7.')).toBe(
      'After the [exchange|trade] on d5, White can [win the exchange|the-exchange] with Nc7.',
    )
  })

  it('marks the half-open file named by its letter and the minority attack', () => {
    expect(marked('Rc1 puts the rook on the half-open c-file, and the minority attack begins.')).toBe(
      'Rc1 puts the rook on the [half-open c-file|half-open-file], and the [minority attack|minority-attack] begins.',
    )
  })

  it('marks development and tempo in the same comment, and leaves the move alone', () => {
    expect(marked('Nf3 develops with tempo, hitting the queen.')).toBe(
      'Nf3 [develops|development] with [tempo|tempo], hitting the queen.',
    )
  })

  it('reads "check out" as everyday English, not as a check', () => {
    expect(marked('Check out the outpost on d5: no black pawn can ever chase the knight away.')).toBe(
      'Check out the [outpost|outpost] on d5: no black pawn can ever chase the knight away.',
    )
  })

  it('also marks the words the "Por extenso" mode writes for castling, check and mate', () => {
    expect(marked('5. castles short, check')).toBe('5. [castles short|kingside-castling], [check|check]')
    expect(marked('8. castles long')).toBe('8. [castles long|queenside-castling]')
    expect(marked('4. queen takes on f7, checkmate')).toBe('4. queen takes on f7, [checkmate|checkmate]')
  })
})
