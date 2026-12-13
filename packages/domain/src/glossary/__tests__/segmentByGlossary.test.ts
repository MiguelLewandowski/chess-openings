import { describe, it, expect } from 'vitest'
import { segmentByGlossary, type GlossarySegment } from '../segmentByGlossary'
import type { GlossaryTerm } from '../GlossaryTerm'

// A small fake glossary, so these tests pin the matching rules and not the real content.
const TERMS: GlossaryTerm[] = [
  { id: 'open-file', term: 'coluna aberta', forms: ['coluna aberta', 'colunas abertas', 'coluna e aberta'], definition: 'def' },
  { id: 'half-open-file', term: 'coluna semiaberta', forms: ['coluna semiaberta', 'coluna semi-aberta', 'colunas semiabertas'], definition: 'def' },
  { id: 'pin', term: 'cravada', forms: ['cravada', 'cravado', 'cravadas'], definition: 'def' },
  { id: 'center', term: 'centro', forms: ['centro'], definition: 'def' },
  { id: 'tempo', term: 'tempo', forms: ['tempo', 'tempos'], blockers: ['ao mesmo tempo'], definition: 'def' },
  { id: 'castling', term: 'roque', forms: ['roque', 'rocar'], definition: 'def' },
  { id: 'kingside-castling', term: 'roque pequeno', forms: ['roque pequeno'], definition: 'def' },
  { id: 'development', term: 'desenvolvimento', forms: ['desenvolvimento', 'desenvolvemos'], definition: 'def' },
  { id: 'trade', term: 'troca', forms: ['troca'], blockers: ['em troca'], definition: 'def' },
  { id: 'plan', term: 'plano', forms: ['plano', 'planos'], definition: 'def' },
  { id: 'x-ray', term: 'raio-X', forms: ['raio-x', 'raio x'], definition: 'def' },
]

// Readable form of the segments: terms in brackets with their id.
const show = (segments: GlossarySegment[]) =>
  segments.map((s) => (s.kind === 'term' ? `[${s.text}|${s.termId}]` : s.text)).join('')

const run = (text: string) => show(segmentByGlossary(text, TERMS))

describe('segmentByGlossary', () => {
  it('returns the whole text as one plain segment when no term appears', () => {
    expect(segmentByGlossary('As brancas abrem com o peão do rei.', TERMS)).toEqual([
      { kind: 'text', text: 'As brancas abrem com o peão do rei.' },
    ])
  })

  it('returns no segments for an empty text', () => {
    expect(segmentByGlossary('', TERMS)).toEqual([])
  })

  it('keeps every character of the original text, in order', () => {
    const text = 'Retomamos com o peão: estrutura simétrica e a coluna e aberta. O Centro é nosso.'
    expect(segmentByGlossary(text, TERMS).map((s) => s.text).join('')).toBe(text)
  })

  it('matches a term inside a real comment from the Francesa lesson', () => {
    expect(run('Retomamos com o peão: estrutura simétrica, peões em d4 e d5 e a coluna e aberta.')).toBe(
      'Retomamos com o peão: estrutura simétrica, peões em d4 e d5 e a [coluna e aberta|open-file].',
    )
  })

  it('ignores case and accents, but shows the text exactly as written', () => {
    expect(run('O CENTRO é das brancas.')).toBe('O [CENTRO|center] é das brancas.')
    expect(run('O cêntro, escrito errado.')).toBe('O [cêntro|center], escrito errado.')
    expect(run('Uma Coluna Semiaberta.')).toBe('Uma [Coluna Semiaberta|half-open-file].')
  })

  it('accepts the hyphenated and the plural forms', () => {
    expect(run('Pressão na coluna semi-aberta.')).toBe('Pressão na [coluna semi-aberta|half-open-file].')
    expect(run('As colunas semiabertas ajudam.')).toBe('As [colunas semiabertas|half-open-file] ajudam.')
    expect(run('Um raio-X na coluna.')).toBe('Um [raio-X|x-ray] na coluna.')
  })

  it('prefers the longest term that starts at the same place', () => {
    expect(run('Fazemos o roque pequeno e depois o roque.')).toBe(
      'Fazemos o [roque pequeno|kingside-castling] e depois o [roque|castling].',
    )
  })

  it('respects word limits: a term never matches inside a longer word', () => {
    expect(run('O descentralizado e o trocado.')).toBe('O descentralizado e o trocado.')
    expect(run('Centroavante não é xadrez.')).toBe('Centroavante não é xadrez.')
  })

  it('never matches inside a move written in notation', () => {
    // "Tc1" or "Cxd5" are not words; nothing glossary-like sits inside them.
    expect(run('Depois de 5.Tc1 e Cxd5, o centro abre.')).toBe('Depois de 5.Tc1 e Cxd5, o [centro|center] abre.')
    expect(run('Raio-x2 não existe, mas raio-x sim.')).toBe('Raio-x2 não existe, mas [raio-x|x-ray] sim.')
  })

  it('highlights only the first occurrence of each term in a comment', () => {
    expect(run('O centro é tudo: quem domina o centro domina a partida.')).toBe(
      'O [centro|center] é tudo: quem domina o centro domina a partida.',
    )
  })

  it('counts different forms of the same term as the same term', () => {
    expect(run('O bispo está cravado; a cravada custa caro.')).toBe('O bispo está [cravado|pin]; a cravada custa caro.')
  })

  it('does not let a shorter term grab a piece of a longer one already shown', () => {
    // The second "roque pequeno" is plain, and its "roque" must not light up on its own.
    expect(run('O roque pequeno é rápido; o roque pequeno também.')).toBe(
      'O [roque pequeno|kingside-castling] é rápido; o roque pequeno também.',
    )
  })

  it('skips the everyday phrases a term hides in', () => {
    expect(run('Ataca o Be3 e o c3 ao mesmo tempo.')).toBe('Ataca o Be3 e o c3 ao mesmo tempo.')
    expect(run('Ao mesmo tempo, ganhamos um tempo.')).toBe('Ao mesmo tempo, ganhamos um [tempo|tempo].')
    expect(run('Em troca, ganham o par de bispos.')).toBe('Em troca, ganham o par de bispos.')
  })

  it('leaves a section label at the start of the comment as plain text', () => {
    // "Plano:" names the section; it is not the word being explained.
    expect(run('Plano: rocar e levar a torre ao centro.')).toBe('Plano: [rocar|castling] e levar a torre ao [centro|center].')
    expect(run('Troca: as brancas ficam com o par.')).toBe('Troca: as brancas ficam com o par.')
    expect(run('  Plano:  o roque vem depois.')).toBe('  Plano:  o [roque|castling] vem depois.')
  })

  it('still marks the same word as a term later in the comment', () => {
    expect(run('Plano: nosso plano é rocar.')).toBe('Plano: nosso [plano|plan] é [rocar|castling].')
  })

  it('marks a term followed by a colon when it is not the first word', () => {
    expect(run('O que importa aqui é o centro: e5 cai.')).toBe('O que importa aqui é o [centro|center]: e5 cai.')
  })

  it('treats a label after a line break as a label too', () => {
    expect(run('Abrimos o jogo.\nPlano: rocar.')).toBe('Abrimos o jogo.\nPlano: [rocar|castling].')
  })
})
