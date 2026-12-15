import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { isMoveOnlyTitle, percentComments, repeatedPhrases, styleProblems } from '../style'

// Real comments from the courses in production on 14/12/2026 (audit items C10 and C11).
const real = JSON.parse(readFileSync(path.join(__dirname, 'fixtures', 'estilo-real.json'), 'utf8')) as {
  francesaPercentuais: { licao: string; comentarios: string[] }
  caroEnRefrão: string[]
  caroPtBom: string[]
}

describe('percentuais de partidas', () => {
  it('should flag the French lesson that quotes amateur percentages in five comments', () => {
    expect(percentComments(real.francesaPercentuais.comentarios)).toHaveLength(5)
    expect(styleProblems(real.francesaPercentuais.comentarios)[0]).toMatch(/5 comentários citam percentual/)
  })

  it('should allow one percentage in a lesson', () => {
    expect(styleProblems([real.francesaPercentuais.comentarios[0], 'O cavalo vai para f3.'])).toEqual([])
  })
})

describe('frase-muleta repetida', () => {
  it('should flag the English Caro-Kann chapter that repeats "White is slightly better"', () => {
    const phrases = repeatedPhrases(real.caroEnRefrão).map((p) => p.phrase)
    expect(phrases.some((p) => p.includes('slightly better'))).toBe(true)
  })

  it('should pass a real chapter written without a refrain', () => {
    expect(styleProblems(real.caroPtBom)).toEqual([])
  })

  it('should not count phrases about a piece or a square as a crutch', () => {
    const comments = ['O peão de e5 trava o centro.', 'Atacamos o peão de e5 de novo.', 'Tudo gira em torno do peão de e5 agora.']
    expect(repeatedPhrases(comments)).toEqual([])
  })

  it('should count a phrase once per comment and report overlapping phrases once', () => {
    const refrain = 'As brancas seguem um pouco melhor.'
    expect(repeatedPhrases([refrain, refrain])).toEqual([])
    expect(repeatedPhrases([refrain, refrain, refrain])).toEqual([{ phrase: 'as brancas seguem um', count: 3 }])
  })
})

describe('títulos', () => {
  it.each(['2...d6', '2...Cc6 3.Cf3 h6', '2.Cf3 d5 3.exd5 exd5 4.De2+', '2.Bc4', '3...h6!?'])(
    'should flag the move-only title %s (Bishop and French courses in production)',
    (title) => expect(isMoveOnlyTitle(title)).toBe(true),
  )

  it.each(['A estrutura Carlsbad', '2.d4 d5 3.Cc3 — Variante Winawer', 'Defesa Berlinense (na Abertura do Bispo)', 'Linha principal | 3.Bd3'])(
    'should accept the title %s',
    (title) => expect(isMoveOnlyTitle(title)).toBe(false),
  )
})
