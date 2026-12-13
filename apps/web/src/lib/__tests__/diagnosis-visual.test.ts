import { describe, it, expect } from 'vitest'
import type { OpeningDiagnosis, OpeningStat, OpeningWeakness } from '@chess-openings/domain'
import { cardRows, chartGroups, chooseHighlight, formatPoints, marginPoints, diagnosisPath } from '../diagnosis-visual'

const stat = (over: Partial<OpeningStat> = {}): OpeningStat => ({
  family: 'French Defense',
  color: 'black',
  games: 38,
  wins: 10,
  draws: 4,
  losses: 24,
  score: 0.316,
  expectedScore: 0.5,
  pointsDiff: -7,
  marginOfError: 0.159,
  zScore: -2.3,
  confidence: 'high',
  averageOpponentRating: 1600,
  evaluation: null,
  typicalLine: [],
  ecos: [],
  ...over,
})

const weakness = (over: Partial<OpeningStat> = {}): OpeningWeakness => ({ ...stat(over), course: null })

const diagnosis = (over: Partial<OpeningDiagnosis> = {}): OpeningDiagnosis => ({
  platform: 'lichess',
  username: 'aluno',
  speeds: ['blitz'],
  gamesAnalyzed: 200,
  partial: false,
  firstGameAt: null,
  lastGameAt: null,
  minGames: 8,
  openings: [],
  weaknesses: [],
  strengths: [],
  ...over,
})

describe('formatPoints', () => {
  it('writes points the Brazilian way, with the sign when asked', () => {
    expect(formatPoints(-7)).toBe('7')
    expect(formatPoints(4.25)).toBe('4,3')
    expect(formatPoints(-4.26, { signed: true })).toBe('−4,3')
    expect(formatPoints(6, { signed: true })).toBe('+6')
    expect(formatPoints(0.02, { signed: true })).toBe('0')
  })
})

describe('marginPoints', () => {
  it('turns the margin of the score into points over the games', () => {
    expect(marginPoints(stat({ marginOfError: 0.159, games: 38 }))).toBeCloseTo(6.042, 3)
  })
})

describe('chooseHighlight', () => {
  it('leads with the costliest weakness, in points left on the table', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness()] }))

    expect(highlight.kind).toBe('weakness')
    expect(highlight.sentence).toBe('Você deixa 7 pontos na mesa com a Defesa Francesa.')
    expect(highlight.detail).toBe(
      'Em 38 partidas, você fez 32% dos pontos; pelo rating dos adversários, o esperado era 50%. Margem de erro: 6 pontos para mais ou para menos.',
    )
    expect(highlight.confidence).toBe('Diferença grande demais para ser só azar.')
  })

  it('says "contra" when the costly opening is the opponent\'s', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness({ family: 'French Defense', color: 'white' })] }))

    expect(highlight.sentence).toBe('Você deixa 7 pontos na mesa contra a Defesa Francesa.')
  })

  it('says so when a weakness may still be partly chance', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness({ confidence: 'moderate', pointsDiff: -1 })] }))

    expect(highlight.sentence).toBe('Você deixa 1 ponto na mesa com a Defesa Francesa.')
    expect(highlight.confidence).toBe('Provavelmente não é azar, mas a amostra ainda é pequena.')
  })

  it('celebrates the best strength when there is no weakness', () => {
    const strength = stat({ family: 'Italian Game', color: 'white', pointsDiff: 6.04, score: 0.875 })
    const highlight = chooseHighlight(diagnosis({ strengths: [strength] }))

    expect(highlight.kind).toBe('strength')
    expect(highlight.sentence).toBe('Com a Abertura Italiana, você faz 6 pontos a mais do que o rating previa.')
  })

  it('is honest when nothing stands out', () => {
    const highlight = chooseHighlight(diagnosis())

    expect(highlight.kind).toBe('none')
    expect(highlight.sentence).toBe('Nenhuma abertura sua está claramente abaixo do esperado.')
  })
})

describe('chartGroups', () => {
  const openings = [
    stat({ family: 'French Defense', color: 'black', pointsDiff: -7, marginOfError: 0.159, games: 38, confidence: 'high' }),
    stat({ family: 'Italian Game', color: 'white', pointsDiff: 6, marginOfError: 0.2, games: 16, confidence: 'high' }),
    stat({ family: 'Sicilian Defense', color: 'black', pointsDiff: 1, marginOfError: 0.3, games: 10, confidence: 'low' }),
    stat({ family: 'London System', color: 'white', pointsDiff: -2, marginOfError: 0.25, games: 12, confidence: 'moderate' }),
  ]

  it('splits by color, worst first, with the interval and a tone that keeps chance neutral', () => {
    const { groups } = chartGroups(openings)

    expect(groups.map((g) => g.title)).toEqual(['Com as brancas', 'Com as pretas'])
    const [white, black] = groups
    expect(white.rows.map((r) => r.label)).toEqual(['Sistema Londres', 'Abertura Italiana'])
    expect(black.rows.map((r) => r.label)).toEqual(['Defesa Francesa', 'Defesa Siciliana'])
    expect(chartGroups([stat({ family: 'French Defense', color: 'white' })]).groups[0].rows[0].label).toBe('Contra a Defesa Francesa')
    expect(black.rows[0]).toMatchObject({ games: 38, diff: -7, tone: 'below' })
    expect(black.rows[0].low).toBeCloseTo(-7 - 6.042, 3)
    expect(black.rows[0].high).toBeCloseTo(-7 + 6.042, 3)
    expect(black.rows[1].tone).toBe('chance')
    expect(white.rows[1].tone).toBe('above')
  })

  it('uses one symmetric scale for both colors, covering every interval', () => {
    const { scaleMax } = chartGroups(openings)

    // The widest end: the French's −13.04.
    expect(scaleMax).toBe(14)
  })

  it('drops a color without games', () => {
    const { groups } = chartGroups([openings[0]])

    expect(groups.map((g) => g.color)).toEqual(['black'])
  })
})

describe('cardRows', () => {
  it('keeps the openings with the largest gaps, worst first, named with their color', () => {
    const rows = cardRows(
      [
        stat({ family: 'French Defense', color: 'black', pointsDiff: -7 }),
        stat({ family: 'Italian Game', color: 'white', pointsDiff: 6 }),
        stat({ family: 'Sicilian Defense', color: 'black', pointsDiff: 0.5, confidence: 'low' }),
        stat({ family: 'London System', color: 'white', pointsDiff: -2, confidence: 'moderate' }),
      ],
      3,
    )

    expect(rows.map((r) => r.label)).toEqual(['Defesa Francesa', 'Sistema Londres', 'Abertura Italiana'])
  })

  it('always keeps the opening of the headline, even when others have larger gaps', () => {
    const rows = cardRows(
      [
        stat({ family: 'Scandinavian Defense', color: 'black', pointsDiff: -1.8, confidence: 'low' }),
        stat({ family: 'Trompowsky Attack', color: 'white', pointsDiff: 2.7 }),
        stat({ family: 'Queens Pawn Game', color: 'white', pointsDiff: 2.2 }),
        stat({ family: 'English Opening', color: 'white', pointsDiff: -1.8, confidence: 'moderate' }),
      ],
      3,
      { family: 'English Opening', color: 'white' },
    )

    expect(rows.map((r) => r.label)).toEqual([
      'Abertura Inglesa',
      'Abertura do Peão da Dama',
      'Ataque Trompowsky',
    ])
  })
})

describe('diagnosisPath', () => {
  it('is the permanent link of the diagnosis', () => {
    expect(diagnosisPath('chesscom', 'GothamChess')).toBe('/diagnostico/chesscom/GothamChess')
  })
})
