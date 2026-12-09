import { describe, expect, it } from 'vitest'
import { readRepertoireText, RepertoireSyntaxError } from '../pgn/lines'
import { localizeCardTitle, localizeNotation } from '../chess/notation'
import { LEVELS, renderTeaching, themesForLevel } from '../author/teaching'
import { renderAuthorInstructions, renderReviewerInstructions } from '../agent'

const HEADER = (extra: string) => `# Defesa Francesa — Nível 1
cor: pretas
${extra}

## Variante do Avanço
1.e4 e6 2.d4 d5 3.e5 c5
`

describe('readRepertoireText teaching header', () => {
  it('should read level, language and themes from the header', () => {
    const rep = readRepertoireText(HEADER('nivel: 2\nidioma: en\ntemas: defesa-francesa'))
    expect(rep.level).toBe(2)
    expect(rep.language).toBe('en')
    expect(rep.themes).toBe('defesa-francesa')
  })

  it('should keep the old behaviour when the header has none of them', () => {
    const rep = readRepertoireText(HEADER(''))
    expect(rep.level).toBeUndefined()
    expect(rep.language).toBe('pt')
    expect(rep.themes).toBeUndefined()
  })

  it('should reject a level outside 1-5 and an unknown language', () => {
    expect(() => readRepertoireText(HEADER('nivel: 6'))).toThrow(RepertoireSyntaxError)
    expect(() => readRepertoireText(HEADER('idioma: fr'))).toThrow(RepertoireSyntaxError)
  })
})

const THEMES = `# Temas da Defesa Francesa

## O bispo de c8 preso (nível 1)
O peão de e6 tranca o bispo de c8.

## A corrente de peões (nível 3)
Atacar a base da corrente.

## Ruptura com ...f6 (nível 5)
Quando o centro está fechado.
`

describe('themesForLevel', () => {
  it('should keep only the themes up to the level', () => {
    expect(themesForLevel(THEMES, 1)).toContain('O bispo de c8 preso')
    expect(themesForLevel(THEMES, 1)).not.toContain('corrente')
    expect(themesForLevel(THEMES, 3)).toContain('A corrente de peões')
    expect(themesForLevel(THEMES, 3)).not.toContain('Ruptura')
    expect(themesForLevel(THEMES, 5)).toContain('Ruptura com ...f6')
  })

  it('should drop the "(nível N)" marker from the titles the author reads', () => {
    expect(themesForLevel(THEMES, 5)).not.toMatch(/nível \d\)/)
  })
})

describe('renderTeaching', () => {
  it('should describe the level audience, the language and the themes', () => {
    const text = renderTeaching({ level: 1, language: 'en', themesText: THEMES })
    expect(text).toContain(LEVELS[1].name)
    expect(text).toContain(LEVELS[1].audience)
    expect(text).toMatch(/inglês/)
    expect(text).toContain('O bispo de c8 preso')
    expect(text).not.toContain('Ruptura')
  })

  it('should be empty when neither level nor language changes anything', () => {
    expect(renderTeaching({ level: undefined, language: 'pt', themesText: '' })).toBe('')
  })

  it('should go into both the author and the reviewer instructions', () => {
    const teaching = renderTeaching({ level: 2, language: 'pt', themesText: '' })
    expect(renderAuthorInstructions('', teaching)).toContain(LEVELS[2].name)
    expect(renderReviewerInstructions(teaching)).toContain(LEVELS[2].name)
  })
})

describe('localizeCardTitle', () => {
  it('should keep the importer prefix and translate the rest of a card title', () => {
    expect(localizeCardTitle('Advance Variation | Crítica: após 5.Cf3', 'en')).toBe('Advance Variation | Crítica: after 5.Nf3')
    expect(localizeCardTitle('Variante del Avance | Crítica: após 6.Bd3', 'es')).toBe('Variante del Avance | Crítica: tras 6.Ad3')
    expect(localizeCardTitle('Advance Variation | Armadilha: 6.Bb5?', 'en')).toBe('Advance Variation | Armadilha: 6.Bb5?')
  })

  it('should leave a lesson title and a Portuguese course alone', () => {
    expect(localizeCardTitle('Advance Variation', 'en')).toBe('Advance Variation')
    expect(localizeCardTitle('Variante do Avanço | Crítica: após 5.Cf3', 'pt')).toBe('Variante do Avanço | Crítica: após 5.Cf3')
  })
})

describe('localizeNotation', () => {
  const pt = 'Depois de 4...Cc6 o Dd8 e o Bc4 olham para d4; 5.Tf1 e O-O vêm a seguir, Cxe5+ ganha.'

  it('should turn Portuguese piece letters into English SAN', () => {
    expect(localizeNotation(pt, 'en')).toBe(
      'Depois de 4...Nc6 o Qd8 e o Bc4 olham para d4; 5.Rf1 e O-O vêm a seguir, Nxe5+ ganha.',
    )
  })

  it('should turn them into Spanish letters (bishop is A)', () => {
    expect(localizeNotation(pt, 'es')).toBe(
      'Depois de 4...Cc6 o Dd8 e o Ac4 olham para d4; 5.Tf1 e O-O vêm a seguir, Cxe5+ ganha.',
    )
  })

  it('should map the king and promotions too', () => {
    expect(localizeNotation('Rxd1 e e8=D', 'en')).toBe('Kxd1 e e8=Q')
    expect(localizeNotation('Rxd1 e e8=B', 'es')).toBe('Rxd1 e e8=A')
  })

  it('should not touch words, bare squares or Portuguese text', () => {
    const text = 'Black plays Castle on Board, controls e4 and d5. Dama, Torre, Bom.'
    expect(localizeNotation(text, 'en')).toBe(text)
    expect(localizeNotation(pt, 'pt')).toBe(pt)
  })
})
