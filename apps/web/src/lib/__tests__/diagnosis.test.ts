import { describe, it, expect } from 'vitest'
import type { OpeningStat } from '@chess-openings/domain'
import { MESSAGE_AREAS } from '@/i18n/messages'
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

const pt = MESSAGE_AREAS.diagnosis.pt.sentences
const en = MESSAGE_AREAS.diagnosis.en.sentences
const es = MESSAGE_AREAS.diagnosis.es.sentences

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
    expect(openingLabel('Sicilian Defense', 'pt')).toEqual({ name: 'Defesa Siciliana', article: 'a' })
    expect(openingLabel("Queen's Gambit Declined", 'pt')).toEqual({ name: 'Gambito da Dama Recusado', article: 'o' })
    // Chess.com writes the same families without the apostrophe.
    expect(openingLabel('Queens Gambit Declined', 'pt').name).toBe('Gambito da Dama Recusado')
    expect(openingLabel('Caro Kann Defense', 'pt').name).toBe('Defesa Caro-Kann')
    expect(openingLabel('Caro-Kann Defense', 'pt').name).toBe('Defesa Caro-Kann')
    expect(openingLabel('Unknown', 'pt').name).toBe('Abertura sem classificação')
  })

  it('uses the names of English and Spanish books', () => {
    expect(openingLabel('Queens Gambit Declined', 'en')).toEqual({ name: "Queen's Gambit Declined", article: 'the' })
    expect(openingLabel("Bishop's Opening", 'en').name).toBe("Bishop's Opening")
    expect(openingLabel('Unknown', 'en')).toEqual({ name: 'Unclassified opening', article: 'an' })
    expect(openingLabel('Sicilian Defense', 'es')).toEqual({ name: 'Defensa Siciliana', article: 'la' })
    expect(openingLabel("Bishop's Opening", 'es').name).toBe('Apertura de Alfil')
    expect(openingLabel("Queen's Gambit", 'es')).toEqual({ name: 'Gambito de Dama', article: 'el' })
  })

  it('keeps an unknown name as the platform wrote it', () => {
    expect(openingLabel('Amar Opening', 'pt')).toEqual({ name: 'Amar Opening', article: null })
    expect(openingLabel('Amar Opening', 'es')).toEqual({ name: 'Amar Opening', article: null })
  })
})

describe('openingLabel without the variation', () => {
  it('drops what comes after a comma and knows more common families', () => {
    expect(openingLabel("King's Indian Attack, with e6", 'pt').name).toBe('Ataque Índio do Rei')
    expect(openingLabel("King's Indian Attack, with e6", 'en').name).toBe("King's Indian Attack")
    expect(openingLabel('Nimzowitsch Defense', 'pt').name).toBe('Defesa Nimzowitsch')
    expect(openingLabel('Elephant Gambit', 'es').name).toBe('Gambito Elefante')
    expect(openingLabel('Torre Attack', 'en').name).toBe('Torre Attack')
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
    expect(openingTitle('French Defense', 'white', pt, 'pt')).toBe('Contra a Defesa Francesa')
    expect(openingTitle("King's Indian Attack, with e6", 'black', pt, 'pt')).toBe('Contra o Ataque Índio do Rei')
    expect(openingTitle('Caro-Kann Defense', 'black', pt, 'pt')).toBe('Defesa Caro-Kann')
    expect(openingTitle('English Opening', 'white', pt, 'pt')).toBe('Abertura Inglesa')
    expect(openingWith('French Defense', 'white', pt, 'pt')).toBe('contra a Defesa Francesa')
    expect(openingWith('Caro-Kann Defense', 'black', pt, 'pt')).toBe('com a Defesa Caro-Kann')
  })

  it('says the same in English and Spanish', () => {
    expect(openingWith('French Defense', 'white', en, 'en')).toBe('against the French Defence')
    expect(openingTitle("King's Indian Attack", 'black', en, 'en')).toBe("Against the King's Indian Attack")
    expect(openingWith('Caro-Kann Defense', 'black', en, 'en')).toBe('with the Caro-Kann Defence')
    expect(openingWith('French Defense', 'white', es, 'es')).toBe('contra la Defensa Francesa')
    expect(openingTitle('French Defense', 'white', es, 'es')).toBe('Contra la Defensa Francesa')
    expect(openingWith('English Opening', 'white', es, 'es')).toBe('jugando la Apertura Inglesa')
  })

  it('keeps the color when the name does not say who chose it', () => {
    expect(openingTitle('Unknown', 'white', pt, 'pt')).toBe('Abertura sem classificação de brancas')
    expect(openingWith('Unknown', 'black', en, 'en')).toBe('with an Unclassified opening as Black')
    expect(openingTitle('Amar Opening', 'black', pt, 'pt')).toBe('Contra Amar Opening')
  })
})

describe('scoreSentence', () => {
  it('says "contra" when the opening was the opponent\'s choice', () => {
    expect(scoreSentence(stat({ family: 'French Defense', color: 'white' }), pt, 'pt')).toMatch(/^Contra a Defesa Francesa, você fez/)
    expect(scoreSentence(stat({ family: 'French Defense', color: 'white' }), en, 'en')).toMatch(/^Against the French Defence, you scored/)
  })

  it('turns the numbers into one sentence a beginner reads', () => {
    expect(scoreSentence(stat(), pt, 'pt')).toBe(
      'Com a Defesa Siciliana, você fez 38% dos pontos em 41 partidas. Pelo rating dos adversários, o esperado era 50%.',
    )
  })

  it('handles a family without translation and a single game', () => {
    expect(scoreSentence(stat({ family: 'Amar Opening', color: 'white', games: 1, score: 1, expectedScore: 0.5 }), pt, 'pt')).toBe(
      'Com Amar Opening, você fez 100% dos pontos em 1 partida. Pelo rating dos adversários, o esperado era 50%.',
    )
  })

  it('says the same in English and Spanish', () => {
    expect(scoreSentence(stat(), en, 'en')).toBe(
      'With the Sicilian Defence, you scored 38% of the points in 41 games. Going by your opponents’ ratings, you were expected to score 50%.',
    )
    expect(scoreSentence(stat({ family: 'Queens Gambit', color: 'white', games: 1 }), es, 'es')).toBe(
      'Jugando el Gambito de Dama, sumaste 38% de los puntos en 1 partida. Según el rating de tus rivales, lo esperado era 50%.',
    )
  })
})

describe('marginSentence', () => {
  // stat(): −5,1 points in 41 games. Margin 0,12 → ±4,9 points (band below zero); 0,15 → ±6,2 (crosses zero).
  it('follows the drawn 95% band: clear only when it does not cross zero', () => {
    expect(marginSentence(stat({ confidence: 'high', marginOfError: 0.12 }), pt, 'pt')).toBe(
      'A diferença é grande demais para ser só acaso (margem de erro de 12 pontos percentuais).',
    )
    expect(marginSentence(stat({ confidence: 'moderate', marginOfError: 0.15 }), pt, 'pt')).toBe(
      'A diferença cabe no acaso (margem de erro de 15 pontos percentuais).',
    )
    expect(marginSentence(stat({ confidence: 'low', marginOfError: 0.2 }), en, 'en')).toBe(
      'The gap is within chance (margin of error of 20 percentage points).',
    )
    expect(marginSentence(stat({ confidence: 'high', marginOfError: 0.12 }), es, 'es')).toBe(
      'La diferencia es demasiado grande para ser solo azar (margen de error de 12 puntos porcentuales).',
    )
  })
})

describe('evaluationSentence', () => {
  it('reads the engine average in pawns, from the player side', () => {
    expect(evaluationSentence({ games: 9, averageCp: -85 }, pt, 'pt')).toBe(
      'Nas 9 partidas com análise da engine, você saiu do 10º lance com cerca de 0,9 peão a menos, em média.',
    )
    expect(evaluationSentence({ games: 4, averageCp: 230 }, pt, 'pt')).toBe(
      'Nas 4 partidas com análise da engine, você saiu do 10º lance com cerca de 2,3 peões a mais, em média.',
    )
    expect(evaluationSentence({ games: 3, averageCp: 10 }, pt, 'pt')).toBe(
      'Nas 3 partidas com análise da engine, você saiu do 10º lance com a posição equilibrada, em média.',
    )
  })

  // es-419 writes decimals with a point, as in Mexico.
  it('writes the number and the plural the way each language does', () => {
    expect(evaluationSentence({ games: 9, averageCp: -85 }, en, 'en')).toBe(
      'In the 9 games with engine analysis, you came out of move 10 about 0.9 pawns down, on average.',
    )
    expect(evaluationSentence({ games: 1, averageCp: 100 }, en, 'en')).toBe(
      'In the one game with engine analysis, you came out of move 10 about 1.0 pawns up, on average.',
    )
    expect(evaluationSentence({ games: 4, averageCp: 230 }, es, 'es')).toBe(
      'En las 4 partidas con análisis del motor, saliste de la jugada 10 con cerca de 2.3 peones de más, en promedio.',
    )
    expect(evaluationSentence({ games: 3, averageCp: -100 }, es, 'es')).toBe(
      'En las 3 partidas con análisis del motor, saliste de la jugada 10 con cerca de 1.0 peón menos, en promedio.',
    )
  })
})

describe('numberedLine', () => {
  it('numbers the moves with the letters of the interface language', () => {
    expect(numberedLine(['e4', 'c5', 'Nf3', 'd6', 'Bb5+'], 'pt')).toBe('1.e4 c5 2.Cf3 d6 3.Bb5+')
    expect(numberedLine(['e4', 'c5', 'Nf3', 'd6', 'Bb5+'], 'en')).toBe('1.e4 c5 2.Nf3 d6 3.Bb5+')
    expect(numberedLine(['e4', 'c5', 'Nf3', 'd6', 'Bb5+'], 'es')).toBe('1.e4 c5 2.Cf3 d6 3.Ab5+')
  })
})

describe('deviationSentence', () => {
  it('says where the player left the course and what the course plays', () => {
    const line = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']
    expect(deviationSentence({ line, played: 'Nc6', courseMoves: ['Nf6'], games: 12 }, pt, 'pt')).toBe(
      'Em 12 partidas você saiu da linha do curso em 4...Cc6; o curso joga 4...Cf6.',
    )
    expect(deviationSentence({ line: ['e4', 'c5'], played: 'Bc4', courseMoves: ['Nf3', 'c3'], games: 1 }, pt, 'pt')).toBe(
      'Em 1 partida você saiu da linha do curso em 2.Bc4; o curso joga 2.Cf3 ou 2.c3.',
    )
  })

  it('in English and Spanish, with their letters', () => {
    expect(deviationSentence({ line: ['e4', 'c5'], played: 'Bc4', courseMoves: ['Nf3', 'c3'], games: 1 }, en, 'en')).toBe(
      'In 1 game you left the course line at 2.Bc4; the course plays 2.Nf3 or 2.c3.',
    )
    expect(deviationSentence({ line: ['e4', 'c5'], played: 'Bc4', courseMoves: ['Nf3', 'c3'], games: 2 }, es, 'es')).toBe(
      'En 2 partidas saliste de la línea del curso en 2.Ac4; el curso juega 2.Cf3 o 2.c3.',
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
    expect(partialSentence({ partial: true, gamesAnalyzed: 120, platform: 'lichess' }, pt, 'pt')).toBe(
      'Lemos 120 das suas últimas partidas: o Lichess estava lento. O diagnóstico usa essas.',
    )
  })

  it('in English and Spanish', () => {
    expect(partialSentence({ partial: true, gamesAnalyzed: 120, platform: 'lichess' }, en, 'en')).toBe(
      'We read 120 of your latest games: Lichess was slow. The diagnosis uses those.',
    )
    expect(partialSentence({ partial: true, gamesAnalyzed: 1, platform: 'chesscom' }, es, 'es')).toBe(
      'Leímos 1 de tus últimas partidas: Chess.com estaba lento. El diagnóstico usa esa.',
    )
  })

  it('names the platform and handles a single game', () => {
    expect(partialSentence({ partial: true, gamesAnalyzed: 1, platform: 'chesscom' }, pt, 'pt')).toBe(
      'Lemos 1 das suas últimas partidas: o Chess.com estava lento. O diagnóstico usa essa.',
    )
  })

  it('says nothing when every game arrived', () => {
    expect(partialSentence({ partial: false, gamesAnalyzed: 200, platform: 'lichess' }, pt, 'pt')).toBeNull()
  })
})
