import { describe, it, expect } from 'vitest'
import type { OpeningStat } from '@chess-openings/domain'
import { MESSAGE_AREAS } from '@/i18n/messages'
import { chartGroups, diagnosisPath, formatPoints, marginPoints, pointsText } from '../diagnosis-visual'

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
  verdict: 'below',
  averageOpponentRating: 1600,
  evaluation: null,
  typicalLine: [],
  ecos: [],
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

describe('chartGroups', () => {
  const openings = [
    stat({ family: 'French Defense', color: 'black', pointsDiff: -7, marginOfError: 0.159, games: 38, verdict: 'below' }),
    stat({ family: 'Italian Game', color: 'white', pointsDiff: 6, marginOfError: 0.2, games: 16, verdict: 'above' }),
    stat({ family: 'Sicilian Defense', color: 'black', pointsDiff: 1, marginOfError: 0.3, games: 10, verdict: 'chance' }),
    stat({ family: 'London System', color: 'white', pointsDiff: -4, marginOfError: 0.25, games: 12, verdict: 'chance' }),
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
    // London: −4 ± 3 is below zero on its own, but not after counting the four openings: neutral.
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

describe('diagnosisPath', () => {
  it('is the permanent link of the diagnosis', () => {
    expect(diagnosisPath('chesscom', 'GothamChess')).toBe('/diagnostico/chesscom/GothamChess')
  })
})
