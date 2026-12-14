import { describe, it, expect } from 'vitest'
import type { OpeningDiagnosis, OpeningStat, OpeningWeakness } from '@chess-openings/domain'
import { MESSAGE_AREAS } from '@/i18n/messages'
import { cardRows, chartGroups, chooseHighlight, diagnosisPath, formatPoints, marginPoints, marginVerdict, pointsText } from '../diagnosis-visual'

const pt = MESSAGE_AREAS.diagnosis.pt
const en = MESSAGE_AREAS.diagnosis.en
const es = MESSAGE_AREAS.diagnosis.es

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

const weakness = (over: Partial<OpeningStat> = {}): OpeningWeakness => ({ ...stat(over), course: null, relatedCourse: null })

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

describe('formatPoints and pointsText', () => {
  it('writes points the way each language does, with the sign when asked', () => {
    expect(formatPoints(-7, 'pt')).toBe('7')
    expect(formatPoints(4.25, 'pt')).toBe('4,3')
    expect(formatPoints(4.25, 'en')).toBe('4.3')
    expect(formatPoints(-4.26, 'pt', { signed: true })).toBe('−4,3')
    expect(formatPoints(6, 'pt', { signed: true })).toBe('+6')
    expect(formatPoints(0.02, 'pt', { signed: true })).toBe('0')
  })

  it('puts the right plural after the number', () => {
    expect(pointsText(1, pt, 'pt')).toBe('1 ponto')
    expect(pointsText(1.8, pt, 'pt')).toBe('1,8 pontos')
    expect(pointsText(1, en, 'en')).toBe('1 point')
    expect(pointsText(2.3, es, 'es')).toBe('2.3 puntos')
  })
})

describe('marginPoints', () => {
  it('turns the margin of the score into points over the games', () => {
    expect(marginPoints(stat({ marginOfError: 0.159, games: 38 }))).toBeCloseTo(6.042, 3)
  })
})

// Golden: EricRosen's French on Lichess, −2,3 points ± 2,9 in 13 games: the band runs from
// −5,2 to +0,6, so it crosses zero and must not be sold as certain.
const ERIC_FRENCH = { family: 'French Defense', color: 'black' as const, games: 13, pointsDiff: -2.3, marginOfError: 2.9 / 13, confidence: 'moderate' as const, score: 0.5, expectedScore: 0.68 }

describe('marginVerdict', () => {
  it('golden: a band that crosses zero is "could still be chance", whatever the z-score says', () => {
    expect(marginVerdict(stat(ERIC_FRENCH))).toBe('chance')
  })

  it('only a band wholly below (or above) zero is a clear finding', () => {
    expect(marginVerdict(stat({ pointsDiff: -7, marginOfError: 0.159, games: 38 }))).toBe('below')
    expect(marginVerdict(stat({ pointsDiff: 6, marginOfError: 0.2, games: 16 }))).toBe('above')
    expect(marginVerdict(stat({ pointsDiff: 1, marginOfError: 0.3, games: 10 }))).toBe('chance')
  })
})

describe('chooseHighlight', () => {
  it('golden: EricRosen\'s French says it can still be chance', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness(ERIC_FRENCH)] }), pt, 'pt')

    expect(highlight.sentence).toBe('Você pode estar deixando 2,3 pontos na mesa com a Defesa Francesa.')
    expect(highlight.confidence).toBe('Ainda pode ser azar: com 13 partidas a diferença cabe na margem de erro.')
    expect(chooseHighlight(diagnosis({ weaknesses: [weakness(ERIC_FRENCH)] }), en, 'en').confidence).toBe(
      'It could still be chance: with 13 games, the gap fits inside the margin of error.',
    )
    expect(chooseHighlight(diagnosis({ weaknesses: [weakness(ERIC_FRENCH)] }), en, 'en').sentence).toBe(
      'You may be leaving 2.3 points on the table with the French Defence.',
    )
    expect(chooseHighlight(diagnosis({ weaknesses: [weakness(ERIC_FRENCH)] }), es, 'es').sentence).toBe(
      'Puede que estés dejando 2.3 puntos sobre la mesa jugando la Defensa Francesa.',
    )
  })

  it('leads with the costliest weakness, in points left on the table', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness()] }), pt, 'pt')

    expect(highlight.kind).toBe('weakness')
    expect(highlight.sentence).toBe('Você deixa 7 pontos na mesa com a Defesa Francesa.')
    expect(highlight.detail).toBe(
      'Em 38 partidas, você fez 32% dos pontos; pelo rating dos adversários, o esperado era 50%. Margem de erro: 6 pontos para mais ou para menos.',
    )
    expect(highlight.confidence).toBe('Dificilmente é azar: a margem de erro inteira fica abaixo do previsto.')
  })

  it('says "against" when the costly opening is the opponent\'s, in the three languages', () => {
    const d = diagnosis({ weaknesses: [weakness({ family: 'French Defense', color: 'white' })] })

    expect(chooseHighlight(d, pt, 'pt').sentence).toBe('Você deixa 7 pontos na mesa contra a Defesa Francesa.')
    expect(chooseHighlight(d, en, 'en').sentence).toBe('You leave 7 points on the table against the French Defence.')
    expect(chooseHighlight(d, es, 'es').sentence).toBe('Dejas 7 puntos sobre la mesa contra la Defensa Francesa.')
  })

  it('writes one point in the singular', () => {
    const highlight = chooseHighlight(diagnosis({ weaknesses: [weakness({ confidence: 'moderate', pointsDiff: -1, marginOfError: 0.02 })] }), pt, 'pt')

    expect(highlight.sentence).toBe('Você deixa 1 ponto na mesa com a Defesa Francesa.')
  })

  it('applies the same rule to strengths', () => {
    const lucky = stat({ family: 'Italian Game', color: 'white', pointsDiff: 2, marginOfError: 0.2, games: 16 })
    expect(chooseHighlight(diagnosis({ strengths: [lucky] }), pt, 'pt').sentence).toBe(
      'Com a Abertura Italiana, você pode estar fazendo 2 pontos a mais do que o rating previa.',
    )
    expect(chooseHighlight(diagnosis({ strengths: [lucky] }), pt, 'pt').confidence).toBe(
      'Ainda pode ser azar: com 16 partidas a diferença cabe na margem de erro.',
    )
    const clear = stat({ family: 'Italian Game', color: 'white', pointsDiff: 6, marginOfError: 0.2, games: 16 })
    expect(chooseHighlight(diagnosis({ strengths: [clear] }), pt, 'pt').confidence).toBe(
      'Dificilmente é sorte: a margem de erro inteira fica acima do previsto.',
    )
  })

  it('celebrates the best strength when there is no weakness', () => {
    const strength = stat({ family: 'Italian Game', color: 'white', pointsDiff: 6.04, score: 0.875, marginOfError: 0.1 })

    expect(chooseHighlight(diagnosis({ strengths: [strength] }), pt, 'pt').sentence).toBe(
      'Com a Abertura Italiana, você faz 6 pontos a mais do que o rating previa.',
    )
    expect(chooseHighlight(diagnosis({ strengths: [strength] }), en, 'en').kind).toBe('strength')
  })

  it('is honest when nothing stands out', () => {
    const highlight = chooseHighlight(diagnosis(), pt, 'pt')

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
    const { groups } = chartGroups(openings, pt, 'pt')

    expect(groups.map((g) => g.title)).toEqual(['Com as brancas', 'Com as pretas'])
    const [white, black] = groups
    expect(white.rows.map((r) => r.label)).toEqual(['Sistema Londres', 'Abertura Italiana'])
    expect(black.rows.map((r) => r.label)).toEqual(['Defesa Francesa', 'Defesa Siciliana'])
    expect(black.rows[0]).toMatchObject({ games: 38, diff: -7, tone: 'below' })
    expect(black.rows[0].low).toBeCloseTo(-7 - 6.042, 3)
    expect(black.rows[0].high).toBeCloseTo(-7 + 6.042, 3)
    expect(black.rows[1].tone).toBe('chance')
    expect(white.rows[1].tone).toBe('above')
    // London: −2 ± 3 crosses zero, so it is drawn as chance even with a "moderate" z.
    expect(white.rows[0].tone).toBe('chance')
  })

  it('names the opponent\'s openings with "against", in the visitor\'s language', () => {
    const french = [stat({ family: 'French Defense', color: 'white' })]
    expect(chartGroups(french, pt, 'pt').groups[0].rows[0].label).toBe('Contra a Defesa Francesa')
    expect(chartGroups(french, en, 'en').groups[0]).toMatchObject({ title: 'With White', rows: [{ label: 'Against the French Defence' }] })
  })

  it('uses one symmetric scale for both colors, covering every interval', () => {
    // The widest end: the French's −13.04.
    expect(chartGroups(openings, pt, 'pt').scaleMax).toBe(14)
  })

  it('drops a color without games', () => {
    expect(chartGroups([openings[0]], pt, 'pt').groups.map((g) => g.color)).toEqual(['black'])
  })
})

describe('cardRows', () => {
  it('keeps the openings with the largest gaps, worst first', () => {
    const rows = cardRows(
      [
        stat({ family: 'French Defense', color: 'black', pointsDiff: -7 }),
        stat({ family: 'Italian Game', color: 'white', pointsDiff: 6 }),
        stat({ family: 'Sicilian Defense', color: 'black', pointsDiff: 0.5, confidence: 'low' }),
        stat({ family: 'London System', color: 'white', pointsDiff: -2, confidence: 'moderate' }),
      ],
      3,
      pt,
      'pt',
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
      pt,
      'pt',
      { family: 'English Opening', color: 'white' },
    )

    expect(rows.map((r) => r.label)).toEqual(['Abertura Inglesa', 'Abertura do Peão da Dama', 'Ataque Trompowsky'])
  })
})

describe('diagnosisPath', () => {
  it('is the permanent link of the diagnosis', () => {
    expect(diagnosisPath('chesscom', 'GothamChess')).toBe('/diagnostico/chesscom/GothamChess')
  })
})
