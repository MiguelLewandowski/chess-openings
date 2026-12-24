import { describe, it, expect } from 'vitest'
import type { DiagnosedOpening, DiagnosisLead, NextStep, NextStepReason, OpeningDiagnosis } from '@chess-openings/domain'
import { MESSAGE_AREAS } from '@/i18n/messages'
import { diagramOf, expectation, headline, lessonLabel, nextStepHref, nextStepReason, otherFindings, shortOpening, verdictSentence } from '../diagnosis-reading'

const pt = MESSAGE_AREAS.diagnosis.pt
const en = MESSAGE_AREAS.diagnosis.en
const es = MESSAGE_AREAS.diagnosis.es

const FRENCH_COURSE = {
  slug: 'defesa-francesa-equilibrado',
  name: 'Defesa Francesa — Equilibrado',
  family: 'defesa-francesa',
  style: 'BALANCED' as const,
  language: 'pt' as const,
}

// 53 Frenches with Black, 45%, and 3...Bd7 in 14 of them.
const french = (over: Partial<DiagnosedOpening> = {}): DiagnosedOpening => ({
  family: 'French Defense',
  color: 'black',
  games: 53,
  wins: 22,
  draws: 4,
  losses: 27,
  score: 0.453,
  expectedScore: 0.49,
  pointsDiff: -2,
  marginOfError: 0.13,
  verdict: 'chance',
  averageOpponentRating: 1500,
  evaluation: null,
  typicalLine: ['e4', 'e6', 'd4', 'd5'],
  ecos: ['C00'],
  relatedCourse: null,
  course: {
    ...FRENCH_COURSE,
    coveredGames: 53,
    deviation: { line: ['e4', 'e6', 'd4', 'd5', 'e5'], played: 'Bd7', courseMoves: ['c5'], games: 14, lesson: { id: 'l2', number: 2, title: 'Avanço' } },
  },
  ...over,
})

const lead = (kind: DiagnosisLead['kind'], over: Partial<DiagnosedOpening> = {}): DiagnosisLead => ({ kind, opening: french(over) })

describe('shortOpening', () => {
  it('drops the "Defence"/"Opening" word when what remains is a name', () => {
    expect(shortOpening('French Defense', 'pt')).toBe('a Francesa')
    expect(shortOpening('French Defense', 'en')).toBe('the French')
    expect(shortOpening('French Defense', 'es')).toBe('la Francesa')
    expect(shortOpening("Bishop's Opening", 'pt')).toBe('a Abertura do Bispo')
    expect(shortOpening("Queen's Gambit Declined", 'pt')).toBe('o Gambito da Dama Recusado')
    expect(shortOpening('Amar Opening', 'pt')).toBe('Amar Opening')
  })
})

describe('headline', () => {
  it('golden: without a proven weakness, the fact and nothing else', () => {
    expect(headline(lead('fact'), pt, 'pt')).toBe('Você jogou a Francesa em 53 partidas e fez 45% dos pontos.')
    expect(headline(lead('fact'), en, 'en')).toBe('You played the French in 53 games and scored 45% of the points.')
    expect(headline(lead('fact'), es, 'es')).toBe('Jugaste la Francesa en 53 partidas y sumaste 45% de los puntos.')
  })

  it('says who chose the opening', () => {
    expect(headline(lead('fact', { color: 'white' }), pt, 'pt')).toBe('Você enfrentou a Francesa em 53 partidas e fez 45% dos pontos.')
    expect(headline(lead('fact', { family: 'Mystery Line', games: 1, score: 1 }), pt, 'pt')).toBe(
      'Você jogou Mystery Line de pretas em 1 partida e fez 100% dos pontos.',
    )
  })

  it('gives the size of a proven gap, for and against', () => {
    expect(headline(lead('weakness', { pointsDiff: -11, verdict: 'below' }), pt, 'pt')).toBe('Você deixou 11 pontos na mesa com a Defesa Francesa.')
    expect(headline(lead('weakness', { pointsDiff: -1, color: 'white' }), en, 'en')).toBe('You left 1 point on the table against the French Defence.')
    expect(headline(lead('strength', { pointsDiff: 11.04, verdict: 'above' }), pt, 'pt')).toBe(
      'Com a Defesa Francesa, você fez 11 pontos a mais do que o rating previa.',
    )
  })
})

describe('expectation and verdict', () => {
  it('compares with what the ratings predicted, without repeating the score of the headline', () => {
    expect(expectation(lead('fact'), pt, 'pt')).toBe('Pelo rating dos adversários, o previsto era 49%.')
    expect(expectation(lead('weakness'), pt, 'pt')).toBe('Você fez 45% dos pontos em 53 partidas. Pelo rating dos adversários, o previsto era 49%.')
  })

  it('never calls a gap that fits in chance weak or strong', () => {
    expect(verdictSentence(french(), 8, pt, 'pt')).toBe('Essa diferença cabe no acaso: não é ponto fraco nem forte.')
    expect(verdictSentence(french({ games: 5 }), 8, pt, 'pt')).toBe('Com 5 partidas, ainda é cedo para dizer se essa diferença é acaso.')
    expect(verdictSentence(french({ verdict: 'below' }), 8, pt, 'pt')).toMatch(/^Dificilmente é azar/)
    expect(verdictSentence(french({ verdict: 'above' }), 8, pt, 'pt')).toMatch(/^Dificilmente é sorte/)
  })
})

describe('diagramOf', () => {
  it('draws the position before the player\'s move, from their side, with both moves and no chess mark', () => {
    const { leaves, ...diagram } = diagramOf(lead('fact'), pt, 'pt')

    expect(diagram.fen.split(' ')[0]).toBe('rnbqkbnr/ppp2ppp/4p3/3pP3/3P4/8/PPP2PPP/RNBQKBNR')
    expect(diagram.orientation).toBe('black')
    expect(diagram.line).toBe('1.e4 e6 2.d4 d5 3.e5')
    // No "?!" and no "!": the numbers do not say the move is bad (VA-04).
    expect(leaves?.played).toEqual({ from: 'c8', to: 'd7', label: '3...Bd7' })
    expect(leaves?.course).toEqual({ from: 'c7', to: 'c5', label: '3...c5' })
    expect(leaves?.lede).toBe('Em 14 das 53 partidas você saiu do livro no lance 3: jogou {played}, e o livro joga {course}.')
    expect(leaves?.notePlayed).toBe('o seu lance em 14 das 53 partidas. Fora do livro não quer dizer errado.')
  })

  it('without a habit of leaving the book, shows where the games usually go', () => {
    const diagram = diagramOf(lead('fact', { course: null }), pt, 'pt')

    expect(diagram).toMatchObject({ line: '1.e4 e6 2.d4 d5', caption: 'A posição mais comum das suas partidas: 1.e4 e6 2.d4 d5.', leaves: null })
    expect(diagramOf(lead('fact', { course: null, typicalLine: [] }), pt, 'pt').caption).toBe('Os lances que definem a abertura: 1.e4 e6.')
  })
})

describe('next step', () => {
  const step = (reason: NextStepReason, lesson: NextStep['lesson'] = { id: 'l2', number: 2, title: 'Avanço' }): NextStep => ({ course: FRENCH_COURSE, lesson, reason })

  it('opens the lesson, or the book when no lesson is open', () => {
    expect(nextStepHref(step({ kind: 'deviation' }))).toBe('/lessons/l2')
    expect(nextStepHref(step({ kind: 'deviation' }, null))).toBe('/openings/defesa-francesa')
  })

  it('gives the true reason, with its counts', () => {
    const say = (reason: NextStepReason) => nextStepReason(step(reason), pt, 'pt')

    expect(say({ kind: 'deviation' })).toBe('A lição que passa pela posição do diagrama.')
    expect(say({ kind: 'same-opening', games: 40, of: 53 })).toBe('O livro começa como 40 das suas 53 partidas nesta abertura.')
    expect(say({ kind: 'also-played', family: 'London System', color: 'white', games: 6 })).toBe(
      'O mais próximo é de outra abertura que você joga: o Sistema Londres, em 6 partidas.',
    )
    expect(say({ kind: 'also-played', family: 'Caro-Kann Defense', color: 'white', games: 9 })).toBe(
      'O mais próximo é de outra abertura que você enfrenta: a Caro-Kann, em 9 partidas.',
    )
    expect(say({ kind: 'first-move', move: 'e4', color: 'black', games: 48, of: 90 })).toBe(
      'O mais próximo responde a 1.e4, o lance que você enfrentou em 48 das suas 90 partidas de pretas.',
    )
    expect(say({ kind: 'first-move', move: 'Nf3', color: 'white', games: 7, of: 90 })).toBe(
      'O mais próximo começa com 1.Cf3, como 7 das suas 90 partidas de brancas.',
    )
    expect(say({ kind: 'kinship', kinship: 'caro-slav' })).toMatch(/Eslava contra 1\.e4/)
    expect(say({ kind: 'catalog' })).toMatch(/^Nenhum dos livros/)
  })
})

describe('lessonLabel', () => {
  const label = (title: string) => lessonLabel({ id: 'l3', number: 3, title }, 'Abertura do Bispo', pt)

  it('gives the name of the lesson, or its number when the title opens on moves', () => {
    expect(label('A escada das duas torres')).toBe('A escada das duas torres')
    expect(label('2...Bc5 — Variante Boi')).toBe('Lição 3')
    expect(label('1...d5 2.Bf4 e6 3.e3 Bd6: a troca em g3 abre a coluna h')).toBe('Lição 3')
  })
})

describe('otherFindings', () => {
  it('leaves out the opening the headline already told', () => {
    const weak = french({ verdict: 'below' })
    const second = french({ family: 'Italian Game', color: 'white', verdict: 'below' })
    const strong = french({ family: 'London System', color: 'white', verdict: 'above' })
    const diagnosis = (over: Partial<OpeningDiagnosis>) => ({ lead: null, weaknesses: [], strengths: [], ...over }) as unknown as OpeningDiagnosis

    expect(otherFindings(diagnosis({ lead: { kind: 'weakness', opening: weak }, weaknesses: [weak, second], strengths: [strong] }))).toEqual({
      weaknesses: [second],
      strengths: [strong],
    })
    expect(otherFindings(diagnosis({ lead: { kind: 'strength', opening: strong }, strengths: [strong] }))).toEqual({ weaknesses: [], strengths: [] })
  })
})
