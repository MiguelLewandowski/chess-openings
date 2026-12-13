import { describe, it, expect } from 'vitest'
import { GLOSSARY } from '../glossary'
import { segmentByGlossary } from '../segmentByGlossary'

const PT = GLOSSARY.pt
const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-\s]+/g, ' ')

// Readable form of the segments: terms in brackets with their id.
const marked = (text: string) =>
  segmentByGlossary(text, PT)
    .map((s) => (s.kind === 'term' ? `[${s.text}|${s.termId}]` : s.text))
    .join('')

describe('GLOSSARY.pt', () => {
  it('has between 60 and 90 concepts, and no translation yet', () => {
    expect(PT.length).toBeGreaterThanOrEqual(60)
    expect(PT.length).toBeLessThanOrEqual(90)
    expect(GLOSSARY.es).toEqual([])
    expect(GLOSSARY.en).toEqual([])
  })

  it('uses unique, language-neutral ids', () => {
    const ids = PT.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })

  it('never gives the same written form to two concepts', () => {
    const owner = new Map<string, string>()
    for (const term of PT) {
      for (const form of term.forms) {
        const key = fold(form)
        expect(owner.get(key), `"${form}" is in ${owner.get(key)} and ${term.id}`).toBeUndefined()
        owner.set(key, term.id)
      }
    }
  })

  it('recognizes the name of every concept as that concept', () => {
    for (const term of PT) {
      expect(segmentByGlossary(term.term, PT), term.id).toEqual([{ kind: 'term', text: term.term, termId: term.id }])
    }
  })

  it('keeps every definition short: one or two sentences, ending in a period', () => {
    for (const term of PT) {
      expect(term.definition.length, term.id).toBeGreaterThan(20)
      expect(term.definition.length, term.id).toBeLessThanOrEqual(230)
      expect(term.definition, term.id).toMatch(/\.$/)
      // Sentence ends, not counting "Ex.:" or the dots of move numbers.
      const sentences = term.definition.replace(/Ex\.:/g, '').match(/[.!?](\s|$)/g) ?? []
      expect(sentences.length, term.id).toBeLessThanOrEqual(2)
    }
  })
})

// Comments copied from content/primeiros-passos.pgn and from the Francesa lessons
// (out/lesson-author/francesa-equilibrado-final.pgn), with the arrows stripped as the importer does.
describe('segmentByGlossary on real lesson comments', () => {
  it('marks the open file named by its letter, and the pawn structure', () => {
    expect(
      marked('Retomamos com o peão: estrutura simétrica, peões em d4 e d5 e a coluna e aberta. A posição é equilibrada.'),
    ).toBe(
      'Retomamos com o peão: [estrutura|pawn-structure] simétrica, peões em d4 e d5 e a [coluna e aberta|open-file]. A posição é equilibrada.',
    )
  })

  it('reads "ao mesmo tempo" as everyday Portuguese, not as a tempo', () => {
    expect(
      marked('O roque é um lance do rei e da torre ao mesmo tempo: o rei anda duas casas em direção à torre.'),
    ).toBe('O [roque|castling] é um lance do rei e da torre ao mesmo tempo: o rei anda duas casas em direção à torre.')
  })

  it('marks a tempo gained, together with development, in the same comment', () => {
    expect(marked('Desenvolvemos o bispo com tempo: a peça branca que estava em e2 precisa sair.')).toBe(
      '[Desenvolvemos|development] o bispo com [tempo|tempo]: a peça branca que estava em e2 precisa sair.',
    )
  })

  it('marks the pin once, whatever form comes first, and leaves the moves alone', () => {
    expect(
      marked('As brancas cravam o Cf6 contra a dama antes de desenvolver o outro cavalo: enquanto a cravada durar, o cavalo não pode sair de f6.'),
    ).toBe(
      'As brancas [cravam|pin] o Cf6 contra a dama antes de [desenvolver|development] o outro cavalo: enquanto a cravada durar, o cavalo não pode sair de f6.',
    )
  })

  it('reads "em troca" as "in return", and still marks the bishop pair', () => {
    expect(marked('Ficam com peões dobrados na coluna c; em troca, ganham o par de bispos.')).toBe(
      'Ficam com [peões dobrados|doubled-pawns] na coluna c; em troca, ganham o [par de bispos|bishop-pair].',
    )
  })

  it('marks a plan comment with castling, development and the open file', () => {
    expect(
      marked('Plano: Com o d5 firme, completamos o desenvolvimento: roque pequeno, Te8 para ocupar a coluna e aberta e o cavalo de b8 saindo por d7.'),
    ).toBe(
      '[Plano|plan]: Com o d5 firme, completamos o [desenvolvimento|development]: [roque pequeno|kingside-castling], Te8 para ocupar a [coluna e aberta|open-file] e o cavalo de b8 saindo por d7.',
    )
  })

  it('marks the pawn break and the trade in the exchange variation', () => {
    expect(marked('Recuperamos o peão desenvolvendo o bispo. O próximo alvo é o e5: a ruptura ...f6 vai atacá-lo.')).toBe(
      'Recuperamos o peão [desenvolvendo|development] o bispo. O próximo alvo é o e5: a [ruptura|pawn-break] ...f6 vai atacá-lo.',
    )
    expect(marked('As brancas trocam no centro: é a Variante da Troca.')).toBe(
      'As brancas trocam no [centro|center]: é a Variante da [Troca|trade].',
    )
  })

  it('also marks the words the "Por extenso" mode writes for castling', () => {
    expect(marked('5. roque pequeno, com xeque')).toBe('5. [roque pequeno|kingside-castling], com [xeque|check]')
  })
})
