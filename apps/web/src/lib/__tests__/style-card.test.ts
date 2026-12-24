import { describe, expect, it } from 'vitest'
import { messagesFor } from '@/i18n/messages'
import { STYLE_QUIZ, type BoardQuestion } from '@chess-openings/domain'
import { cleanCardName, parseCardStyle, quizMove, styleCard, styleCardImagePath, styleCardPath, styleCardPreviewPath } from '@/lib/style-card'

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
    expect(styleCardPreviewPath('Solid', 'Ana')).toBe('/quiz/carta/Solid/imagem?nome=Ana&formato=link')
    expect(styleCardPreviewPath('Solid', '')).toBe('/quiz/carta/Solid/imagem?formato=link')
  })
})

describe('quizMove', () => {
  const karpov = STYLE_QUIZ.find((q): q is BoardQuestion => q.id === 'karpov1990')!
  it('numbers the move and writes it in the letters of the language (en stays English)', () => {
    expect(quizMove(karpov, 'Kb1', 'pt')).toBe('13.Rb1')
    expect(quizMove(karpov, 'Ne2', 'pt')).toBe('13.Ce2')
    expect(quizMove(karpov, 'exf5', 'pt')).toBe('13.exf5')
    expect(quizMove(karpov, 'Bb6', 'es')).toBe('13.Ab6')
    expect(quizMove(karpov, 'Kb1', 'en')).toBe('13.Kb1')
  })
})

describe('styleCard', () => {
  it('fills the card of the Architect with Karpov and 24.Ba7', () => {
    const card = styleCard('Positional', messagesFor('pt').quiz, 'pt')
    expect(card.title).toBe('O Arquiteto')
    expect(card.champion).toBe('Anatoly Karpov')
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

  it("shows the Guardian with Petrosian's own move, in Portuguese letters", () => {
    const card = styleCard('Solid', messagesFor('pt').quiz, 'pt')
    expect(card.move).toBe('18...Cf6')
    expect(card.orientation).toBe('black')
    expect(card.caption).toBe('18...Cf6, Timman x Petrosian, Rio 1979. A posição desta carta.')
    expect(card.detail).toBe('Timman x Petrosian, Rio 1979. A posição desta carta.')
  })

  it('says what the master really played when the card shows another move (the Opera Game)', () => {
    expect(styleCard('Universal', messagesFor('pt').quiz, 'pt').caption).toBe(
      'Partida da Ópera, Paris 1858: Morphy jogou 10.Cxb5; o Equilibrista prefere 10.Bxf6.',
    )
    expect(styleCard('Universal', messagesFor('en').quiz, 'en').caption).toBe(
      'Opera Game, Paris 1858: Morphy played 10.Nxb5; the Balancer prefers 10.Bxf6.',
    )
    expect(styleCard('Universal', messagesFor('es').quiz, 'es').caption).toBe(
      'Partida de la Ópera, París 1858: Morphy jugó 10.Cxb5; el Equilibrista prefiere 10.Axf6.',
    )
  })

  it('never credits the master with a move he did not play, in any language', async () => {
    const { STYLE_ARCHETYPES, signatureOf } = await import('@chess-openings/domain')
    for (const locale of ['pt', 'en', 'es'] as const) {
      for (const style of STYLE_ARCHETYPES) {
        const card = styleCard(style, messagesFor(locale).quiz, locale)
        const { question, playedInGame } = signatureOf(style)
        expect(card.caption, `${locale}.${style}`).toContain(question.master === 'Morphy' ? 'Morphy' : question.game.black)
        if (!playedInGame) expect(card.caption, `${locale}.${style}`).toMatch(/10\.(Nxb5|Cxb5)/)
      }
    }
  })

  it('speaks the language asked for', () => {
    expect(styleCard('Aggressive', messagesFor('en').quiz, 'en').title).toBe('The Attacker')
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

  it('writes the moves of the notes in the letters of each language (pt and es: R D T C; es: A for the bishop)', () => {
    // Golden fixture: the old Portuguese note said "Ne2 e Kb1", in English letters.
    const englishPiece = /\b\d*\.{0,3}[KQN][a-h]?x?[a-h][1-8]/
    expect(englishPiece.test('Karpov jogou 13.Bb6 e, nos dois lances seguintes, Ne2 e Kb1.')).toBe(true)
    for (const locale of ['pt', 'es'] as const) {
      const questions = messagesFor(locale).quiz.questions as Record<string, { note?: string }>
      for (const [id, q] of Object.entries(questions)) {
        if (!q.note) continue
        expect(q.note, `${locale}.${id}`).not.toMatch(englishPiece)
        if (locale === 'es') expect(q.note, `${locale}.${id}`).not.toMatch(/\b\d+\.{1,3}B[a-h]/)
      }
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
