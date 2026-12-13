import { describe, it, expect } from 'vitest'
import type { OpeningStat } from '@chess-openings/domain'
import {
  courseHref,
  deviationSentence,
  evaluationSentence,
  fenAfterMoves,
  marginSentence,
  numberedLine,
  openingLabel,
  openingOwner,
  openingTitle,
  openingWith,
  parseDiagnosisParams,
  partialSentence,
  scoreSentence,
} from '../diagnosis'

const stat = (over: Partial<OpeningStat> = {}): OpeningStat => ({
  family: 'Sicilian Defense',
  color: 'black',
  games: 41,
  wins: 12,
  draws: 7,
  losses: 22,
  score: 0.378,
  expectedScore: 0.502,
  pointsDiff: -5.1,
  marginOfError: 0.15,
  zScore: -1.6,
  confidence: 'moderate',
  averageOpponentRating: 1510,
  evaluation: null,
  typicalLine: ['e4', 'c5', 'Nf3'],
  ecos: ['B50'],
  ...over,
})

describe('openingLabel', () => {
  it('translates the usual families, with their article', () => {
    expect(openingLabel('Sicilian Defense')).toEqual({ name: 'Defesa Siciliana', article: 'a' })
    expect(openingLabel("Queen's Gambit Declined")).toEqual({ name: 'Gambito da Dama Recusado', article: 'o' })
    // Chess.com writes the same families without the apostrophe.
    expect(openingLabel('Queens Gambit Declined').name).toBe('Gambito da Dama Recusado')
    expect(openingLabel('Caro Kann Defense').name).toBe('Defesa Caro-Kann')
    expect(openingLabel('Caro-Kann Defense').name).toBe('Defesa Caro-Kann')
    expect(openingLabel('Unknown').name).toBe('Abertura sem classificação')
  })

  it('keeps an unknown name as the platform wrote it', () => {
    expect(openingLabel('Amar Opening')).toEqual({ name: 'Amar Opening', article: null })
  })

  it('drops the variation after a comma and knows more common families', () => {
    expect(openingLabel("King's Indian Attack, with e6").name).toBe('Ataque Índio do Rei')
    expect(openingLabel('Nimzowitsch Defense').name).toBe('Defesa Nimzowitsch')
    expect(openingLabel('Elephant Gambit').name).toBe('Gambito Elefante')
    expect(openingLabel('Torre Attack').name).toBe('Ataque Torre')
  })
})

describe('openingOwner', () => {
  it('names who chooses the opening, from its name', () => {
    expect(openingOwner('French Defense')).toBe('black')
    expect(openingOwner("King's Indian Attack, with e6")).toBe('white')
    expect(openingOwner('English Opening')).toBe('white')
    expect(openingOwner('Caro-Kann Defense')).toBe('black')
    expect(openingOwner('Russian Game')).toBe('black')
    expect(openingOwner('Italian Game')).toBe('white')
    expect(openingOwner('Albin Countergambit')).toBe('black')
  })

  it('reads the gambits one by one: who offers, or who accepts or declines', () => {
    expect(openingOwner("Queen's Gambit")).toBe('white')
    expect(openingOwner('Queens Gambit Declined')).toBe('black')
    expect(openingOwner("Queen's Gambit Accepted")).toBe('black')
    expect(openingOwner("King's Gambit")).toBe('white')
    expect(openingOwner('Englund Gambit')).toBe('black')
    expect(openingOwner('Elephant Gambit')).toBe('black')
  })

  it('falls back to the English words, and says nothing when the name does not tell', () => {
    expect(openingOwner('Amar Opening')).toBe('white')
    expect(openingOwner('Goldsmith Defense')).toBe('black')
    expect(openingOwner('Unknown')).toBeNull()
    expect(openingOwner('Mystery Line')).toBeNull()
  })
})

describe('openingTitle and openingWith', () => {
  it('golden: the opponent\'s opening reads "contra", the player\'s own needs no color', () => {
    expect(openingTitle('French Defense', 'white')).toBe('Contra a Defesa Francesa')
    expect(openingTitle("King's Indian Attack, with e6", 'black')).toBe('Contra o Ataque Índio do Rei')
    expect(openingTitle('Caro-Kann Defense', 'black')).toBe('Defesa Caro-Kann')
    expect(openingTitle('English Opening', 'white')).toBe('Abertura Inglesa')
    expect(openingWith('French Defense', 'white')).toBe('contra a Defesa Francesa')
    expect(openingWith('Caro-Kann Defense', 'black')).toBe('com a Defesa Caro-Kann')
  })

  it('keeps the color when the name does not say who chose it', () => {
    expect(openingTitle('Unknown', 'white')).toBe('Abertura sem classificação de brancas')
    expect(openingWith('Unknown', 'black')).toBe('com a Abertura sem classificação de pretas')
    expect(openingTitle('Amar Opening', 'black')).toBe('Contra Amar Opening')
  })
})

describe('scoreSentence', () => {
  it('turns the numbers into one sentence a beginner reads', () => {
    expect(scoreSentence(stat())).toBe(
      'Com a Defesa Siciliana, você fez 38% dos pontos em 41 partidas. Pelo rating dos adversários, o esperado era 50%.',
    )
  })

  it('says "contra" when the opening was the opponent\'s choice', () => {
    expect(scoreSentence(stat({ family: 'French Defense', color: 'white' }))).toMatch(/^Contra a Defesa Francesa, você fez/)
  })

  it('handles a family without translation and a single game', () => {
    expect(scoreSentence(stat({ family: 'Amar Opening', color: 'white', games: 1, score: 1, expectedScore: 0.5 }))).toBe(
      'Com Amar Opening, você fez 100% dos pontos em 1 partida. Pelo rating dos adversários, o esperado era 50%.',
    )
  })
})

describe('marginSentence', () => {
  it('states how sure the diagnosis is, in percentage points', () => {
    expect(marginSentence(stat({ confidence: 'high', marginOfError: 0.12 }))).toBe(
      'A diferença é grande demais para ser só azar (margem de erro de 12 pontos percentuais).',
    )
    expect(marginSentence(stat({ confidence: 'moderate', marginOfError: 0.15 }))).toBe(
      'É provável que não seja azar, mas a amostra ainda é pequena (margem de erro de 15 pontos percentuais).',
    )
  })
})

describe('evaluationSentence', () => {
  it('reads the engine average in pawns, from the player side', () => {
    expect(evaluationSentence({ games: 9, averageCp: -85 })).toBe(
      'Nas 9 partidas com análise da engine, você saiu do 10º lance com cerca de 0,9 peão a menos, em média.',
    )
    expect(evaluationSentence({ games: 4, averageCp: 230 })).toBe(
      'Nas 4 partidas com análise da engine, você saiu do 10º lance com cerca de 2,3 peões a mais, em média.',
    )
    expect(evaluationSentence({ games: 3, averageCp: 10 })).toBe(
      'Nas 3 partidas com análise da engine, você saiu do 10º lance com a posição equilibrada, em média.',
    )
  })
})

describe('numberedLine', () => {
  it('numbers the moves and uses the Portuguese letters', () => {
    expect(numberedLine(['e4', 'c5', 'Nf3', 'd6', 'Bb5+'])).toBe('1.e4 c5 2.Cf3 d6 3.Bb5+')
  })
})

describe('deviationSentence', () => {
  it('says where the player left the course and what the course plays', () => {
    const line = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']
    expect(deviationSentence({ line, played: 'Nc6', courseMoves: ['Nf6'], games: 12 })).toBe(
      'Em 12 partidas você saiu da linha do curso em 4...Cc6; o curso joga 4...Cf6.',
    )
    expect(deviationSentence({ line: ['e4', 'c5'], played: 'Bc4', courseMoves: ['Nf3', 'c3'], games: 1 })).toBe(
      'Em 1 partida você saiu da linha do curso em 2.Bc4; o curso joga 2.Cf3 ou 2.c3.',
    )
  })
})

describe('fenAfterMoves', () => {
  it('plays the moves from the initial position', () => {
    expect(fenAfterMoves(['e4', 'c5'])).toBe('rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')
  })

  it('stops at an illegal move instead of throwing', () => {
    expect(fenAfterMoves(['e4', 'Ke7x'])).toBe('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')
  })
})

describe('courseHref', () => {
  it('opens the family when the course is a path of one', () => {
    expect(courseHref({ slug: 'defesa-francesa-equilibrado', family: 'defesa-francesa' })).toBe('/openings/defesa-francesa')
    expect(courseHref({ slug: 'abertura-italiana', family: null })).toBe('/openings/abertura-italiana')
  })
})

describe('parseDiagnosisParams', () => {
  it('reads a valid platform and username', () => {
    expect(parseDiagnosisParams({ plataforma: 'chesscom', usuario: ' Hikaru ' })).toEqual({ platform: 'chesscom', username: 'Hikaru' })
  })

  it('ignores a missing or invalid query', () => {
    expect(parseDiagnosisParams({})).toBeNull()
    expect(parseDiagnosisParams({ plataforma: 'fide', usuario: 'x1' })).toBeNull()
    expect(parseDiagnosisParams({ plataforma: 'lichess', usuario: '' })).toBeNull()
    expect(parseDiagnosisParams({ plataforma: ['lichess'], usuario: 'abc' })).toBeNull()
  })
})

describe('partialSentence', () => {
  it('golden: 200 asked, 120 read in time on a slow Lichess', () => {
    expect(partialSentence({ partial: true, gamesAnalyzed: 120, platform: 'lichess' })).toBe(
      'Lemos 120 das suas últimas partidas: o Lichess estava lento. O diagnóstico usa essas.',
    )
  })

  it('names the platform and handles a single game', () => {
    expect(partialSentence({ partial: true, gamesAnalyzed: 1, platform: 'chesscom' })).toBe(
      'Lemos 1 das suas últimas partidas: o Chess.com estava lento. O diagnóstico usa essa.',
    )
  })

  it('says nothing when every game arrived', () => {
    expect(partialSentence({ partial: false, gamesAnalyzed: 200, platform: 'lichess' })).toBeNull()
  })
})
