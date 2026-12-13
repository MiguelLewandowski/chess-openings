import { describe, it, expect } from 'vitest'
import { GLOSSARY } from '../glossary'
import { segmentByGlossary } from '../segmentByGlossary'

const ES = GLOSSARY.es
const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-\s]+/g, ' ')

// Readable form of the segments: terms in brackets with their id.
const marked = (text: string) =>
  segmentByGlossary(text, ES)
    .map((s) => (s.kind === 'term' ? `[${s.text}|${s.termId}]` : s.text))
    .join('')

describe('GLOSSARY.es', () => {
  it('has between 60 and 90 concepts', () => {
    expect(ES.length).toBeGreaterThanOrEqual(60)
    expect(ES.length).toBeLessThanOrEqual(90)
  })

  it('has exactly the Portuguese ids, in the same order', () => {
    const ids = ES.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual(GLOSSARY.pt.map((t) => t.id))
  })

  it('never gives the same written form to two concepts', () => {
    const owner = new Map<string, string>()
    for (const term of ES) {
      for (const form of term.forms) {
        const key = fold(form)
        expect(owner.get(key), `"${form}" is in ${owner.get(key)} and ${term.id}`).toBeUndefined()
        owner.set(key, term.id)
      }
    }
  })

  it('recognizes the name of every concept as that concept', () => {
    for (const term of ES) {
      expect(segmentByGlossary(term.term, ES), term.id).toEqual([{ kind: 'term', text: term.term, termId: term.id }])
    }
  })

  it('keeps every definition short: one or two sentences, ending in a period', () => {
    for (const term of ES) {
      expect(term.definition.length, term.id).toBeGreaterThan(20)
      expect(term.definition.length, term.id).toBeLessThanOrEqual(230)
      expect(term.definition, term.id).toMatch(/\.$/)
      // Sentence ends, not counting the dots of move numbers.
      const sentences = term.definition.match(/[.!?](\s|$)/g) ?? []
      expect(sentences.length, term.id).toBeLessThanOrEqual(2)
    }
  })
})

// Comments as a Spanish opening lesson would write them.
describe('segmentByGlossary on Spanish lesson comments', () => {
  it('marks the pin and leaves the squares alone', () => {
    expect(marked('Las blancas clavan el caballo de f6 contra la dama.')).toBe(
      'Las blancas [clavan|pin] el caballo de f6 contra la dama.',
    )
  })

  it('reads "al mismo tiempo" as everyday Spanish, not as a tempo', () => {
    expect(marked('El enroque es una jugada del rey y la torre al mismo tiempo.')).toBe(
      'El [enroque|castling] es una jugada del rey y la torre al mismo tiempo.',
    )
  })

  it('marks a tempo gained, together with development', () => {
    expect(marked('Desarrollamos el alfil con tiempo: la dama blanca tiene que moverse.')).toBe(
      '[Desarrollamos|development] el alfil con [tiempo|tempo]: la dama blanca tiene que moverse.',
    )
  })

  it('reads "a cambio" as "in return", and still marks the bishop pair', () => {
    expect(marked('Quedan con peones doblados en la columna c; a cambio, consiguen la pareja de alfiles.')).toBe(
      'Quedan con [peones doblados|doubled-pawns] en la columna c; a cambio, consiguen la [pareja de alfiles|bishop-pair].',
    )
  })

  it('reads "en cambio" as everyday Spanish, and marks the trap', () => {
    expect(marked('En cambio, si las negras toman el peón, caen en una celada.')).toBe(
      'En cambio, si las negras toman el peón, caen en una [celada|trap].',
    )
  })

  it('marks the trade in the Exchange Variation, and the center', () => {
    expect(marked('Las blancas cambian en el centro: es la Variante del Cambio.')).toBe(
      'Las blancas cambian en el [centro|center]: es la Variante del [Cambio|trade].',
    )
  })

  it('marks the half-open file named by its letter and the minority attack, not the "Plan:" heading', () => {
    expect(marked('Plan: Tc1 para ocupar la columna c semiabierta y empezar el ataque de minorías.')).toBe(
      'Plan: Tc1 para ocupar la [columna c semiabierta|half-open-file] y empezar el [ataque de minorías|minority-attack].',
    )
  })

  it('also marks the words the "Por extenso" mode writes for castling, check and mate', () => {
    expect(marked('5. enroque corto, con jaque')).toBe('5. [enroque corto|kingside-castling], con [jaque|check]')
    expect(marked('8. enroque largo')).toBe('8. [enroque largo|queenside-castling]')
    expect(marked('4. dama toma en f7, jaque mate')).toBe('4. dama toma en f7, [jaque mate|checkmate]')
  })
})
