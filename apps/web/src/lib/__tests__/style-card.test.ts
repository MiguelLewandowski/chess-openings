import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { cleanCardName, parseCardStyle, styleCard, styleCardImagePath, styleCardPath } from '@/lib/style-card'

describe('cleanCardName', () => {
  it('keeps a plain name, trimmed and with single spaces', () => {
    expect(cleanCardName('  Miguel   L. ')).toBe('Miguel L.')
  })

  it('drops markup characters and caps the length', () => {
    expect(cleanCardName('<b>Ana</b>')).toBe('bAna/b')
    expect(cleanCardName('x'.repeat(60))).toHaveLength(24)
  })

  it('gives nothing for an empty or missing name', () => {
    expect(cleanCardName('   ')).toBe('')
    expect(cleanCardName(null)).toBe('')
  })
})

describe('parseCardStyle', () => {
  it('accepts the archetype keys only', () => {
    expect(parseCardStyle('Positional')).toBe('Positional')
    expect(parseCardStyle('arquiteto')).toBeNull()
  })
})

describe('card paths', () => {
  it('carries only the style and the chosen name', () => {
    expect(styleCardPath('Solid', 'Ana Lu')).toBe('/quiz/carta/Solid?nome=Ana+Lu')
    expect(styleCardPath('Solid', '')).toBe('/quiz/carta/Solid')
    expect(styleCardImagePath('Solid', 'Ana')).toBe('/quiz/carta/Solid/imagem?nome=Ana')
  })
})

describe('styleCard', () => {
  it('fills the card of the Architect with Karpov, the positional path and 24.Ba7', () => {
    const card = styleCard('Positional', messagesFor('pt').quiz, 'pt')
    expect(card.title).toBe('O Arquiteto')
    expect(card.champion).toBe('Anatoly Karpov')
    expect(card.path).toBe('Caminho Posicional')
    expect(card.move).toBe('24.Ba7')
    expect(card.arrow).toEqual({ from: 'e3', to: 'a7' })
    expect(card.caption).toBe('24.Ba7, Karpov x Unzicker, Nice 1974. A posição desta carta.')
    expect(card.traits.map((t) => [t.label, t.value])).toEqual([
      ['Iniciativa', 2],
      ['Cálculo', 3],
      ['Estrutura', 5],
      ['Defesa', 4],
    ])
  })

  it('speaks the language asked for', () => {
    expect(styleCard('Aggressive', messagesFor('en').quiz, 'en').path).toBe('Tactical path')
  })
})

describe('quiz texts', () => {
  it('has a prompt and a text for every question and option, in every language', async () => {
    const { STYLE_QUIZ, STYLE_ARCHETYPES } = await import('@chess-openings/domain')
    for (const locale of ['pt', 'en', 'es'] as const) {
      const t = messagesFor(locale).quiz
      for (const question of STYLE_QUIZ) {
        const q = (t.questions as Record<string, { prompt: string; options: Record<string, string> }>)[question.id]
        expect(q?.prompt, `${locale}.${question.id}`).toBeTruthy()
        for (const option of question.options) expect(q.options[option.id], `${locale}.${question.id}.${option.id}`).toBeTruthy()
        expect(Object.keys(q.options).sort()).toEqual(question.options.map((o) => o.id).sort())
      }
      for (const style of STYLE_ARCHETYPES) expect(t.archetypes[style].text).toBeTruthy()
    }
  })

  it('never repeats an option text inside a question', async () => {
    const { STYLE_QUIZ } = await import('@chess-openings/domain')
    for (const locale of ['pt', 'en', 'es'] as const) {
      const questions = messagesFor(locale).quiz.questions as Record<string, { options: Record<string, string> }>
      for (const question of STYLE_QUIZ) {
        const texts = Object.values(questions[question.id].options).map((s) => s.trim().toLowerCase())
        expect(new Set(texts).size, `${locale}.${question.id}`).toBe(texts.length)
      }
    }
  })
})
