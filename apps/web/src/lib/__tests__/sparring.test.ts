import { describe, expect, it } from 'vitest'
import { NO_HELP, apiErrorStatus, gameReport, moveRows, parseBestMove, playBackLink, playHref, redoFrom, sideToMove, sparringOutcome, type Ply } from '../sparring'

describe('moveRows', () => {
  it('pairs the moves under the numbers of the starting position', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3'
    expect(moveRows(['Bc4', 'Cf6', 'Cg5'], fen)).toEqual([
      { number: 3, white: 'Bc4', black: 'Cf6' },
      { number: 4, white: 'Cg5', black: null },
    ])
  })

  it('leaves the white slot empty when the game starts with Black to move', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
    expect(moveRows(['e5', 'Cf3'], fen)).toEqual([
      { number: 1, white: null, black: 'e5' },
      { number: 2, white: 'Cf3', black: null },
    ])
  })

  it('is empty before the first move', () => {
    expect(moveRows([], 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toEqual([])
  })
})

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

describe('parseBestMove', () => {
  it('should read the move and ignore the ponder move', () => {
    expect(parseBestMove('bestmove g1f3 ponder d7d5')).toEqual({ from: 'g1', to: 'f3' })
  })

  it('should read a promotion', () => {
    expect(parseBestMove('bestmove e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' })
  })

  it('should return null when there is no move or the line is something else', () => {
    expect(parseBestMove('bestmove (none)')).toBeNull()
    expect(parseBestMove('info depth 10 score cp 20')).toBeNull()
  })
})

describe('sideToMove', () => {
  it('should read the active color from the FEN', () => {
    expect(sideToMove(START)).toBe('white')
    expect(sideToMove('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1')).toBe('black')
  })
})

describe('sparringOutcome', () => {
  // 1.f3 e5 2.g4 Qh4# — White is mated.
  const foolsMate = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'

  it('should be null while the game goes on', () => {
    expect(sparringOutcome([START], 'white')).toBeNull()
  })

  it('should be a loss when the student is mated and a win when the engine is', () => {
    expect(sparringOutcome([foolsMate], 'white')).toEqual({ result: 'loss', reason: 'checkmate' })
    expect(sparringOutcome([foolsMate], 'black')).toEqual({ result: 'win', reason: 'checkmate' })
  })

  it('should be a draw by stalemate', () => {
    expect(sparringOutcome(['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'], 'white')).toEqual({ result: 'draw', reason: 'stalemate' })
  })

  it('should be a draw when the same position appears three times', () => {
    const a = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1'
    const b = 'rnbqkb1r/pppppppp/5n2/8/8/5N2/PPPPPPPP/RNBQKB1R w KQkq - 2 2'
    // Only the move counters differ between repetitions.
    const history = [START, a, b, START.replace(' 0 1', ' 4 3'), a.replace(' 1 1', ' 5 3'), b, START.replace(' 0 1', ' 8 5')]
    expect(sparringOutcome(history, 'white')).toEqual({ result: 'draw', reason: 'repetition' })
  })
})

describe('playBackLink', () => {
  it('goes back to the beginner trail when the game is one of its steps', () => {
    expect(playBackLink('/trilha')).toEqual({ href: '/trilha', target: 'trail' })
    expect(playHref({ color: 'white', level: 'l400', from: '/trilha', nonce: 'x' })).toBe('/play?color=white&level=l400&from=%2Ftrilha&n=x')
  })

  it('goes back to the lesson the game came from', () => {
    expect(playBackLink('/lessons/abc-123')).toEqual({ href: '/lessons/abc-123', target: 'lesson' })
  })

  it('goes back to the openings when there is no lesson to return to', () => {
    const toOpenings = { href: '/openings', target: 'openings' }
    expect(playBackLink(undefined)).toEqual(toOpenings)
    expect(playBackLink('')).toEqual(toOpenings)
    expect(playBackLink('https://evil.example')).toEqual(toOpenings)
    expect(playBackLink('/lessons/../admin')).toEqual(toOpenings)
  })
})

describe('playHref', () => {
  it('starts a game from a position with a side and an opponent', () => {
    const fen = 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
    const href = playHref({ fen, color: 'black', level: 'l800', lesson: 'Caro-Kann: 2.d4' })
    const query = new URLSearchParams(href.split('?')[1])
    expect(href.startsWith('/play?')).toBe(true)
    expect(query.get('fen')).toBe(fen)
    expect(query.get('color')).toBe('black')
    expect(query.get('level')).toBe('l800')
    expect(query.get('lesson')).toBe('Caro-Kann: 2.d4')
  })

  it('leaves the position out for the start of the game', () => {
    expect(playHref({ color: 'white', level: 'l400', nonce: 'x' })).toBe('/play?color=white&level=l400&n=x')
  })

  it('makes every new game a new address, even with the same position, side and opponent', () => {
    const same = { color: 'white' as const, level: 'l400' }
    expect(playHref(same)).not.toBe(playHref(same))
  })
})

describe('gameReport and redoFrom', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
  const afterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'
  const afterNf3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
  const plies: Ply[] = [
    { fen: start, san: null, uci: null, lastMove: null },
    { fen: afterE4, san: 'e4', uci: 'e2e4', lastMove: ['e2', 'e4'] },
    { fen: afterE5, san: 'e5', uci: 'e7e5', lastMove: ['e7', 'e5'] },
    { fen: afterNf3, san: 'Nf3', uci: 'g1f3', lastMove: ['g1', 'f3'] },
  ]

  it('reports the game from its first position with every move', () => {
    expect(gameReport({ gameId: 'g', plies, player: 'white', resigned: true, level: 'l400', help: NO_HELP, lessonId: null })).toEqual({
      gameId: 'g',
      startFen: start,
      moves: ['e2e4', 'e7e5', 'g1f3'],
      player: 'white',
      resigned: true,
      level: 'l400',
      hints: 0,
      undos: 0,
      evalShown: false,
    })
  })

  it('tells the help taken and the lesson the game came from', () => {
    const report = gameReport({ gameId: 'g', plies, player: 'white', resigned: false, level: 'l400', help: { hints: 2, undos: 1, evalShown: true }, lessonId: 'abc' })
    expect(report).toMatchObject({ hints: 2, undos: 1, evalShown: true, lessonId: 'abc' })
  })

  it('starts a redo at the position before the mistake, so the new game reports only the new moves', () => {
    const redo = redoFrom(plies, 2)
    expect(redo).toEqual([{ fen: afterE5, san: null, uci: null, lastMove: ['e7', 'e5'] }])
    const replayed: Ply[] = [...redo, { fen: 'x', san: 'Bc4', uci: 'f1c4', lastMove: ['f1', 'c4'] }]
    expect(gameReport({ gameId: 'g2', plies: replayed, player: 'white', resigned: true, level: 'l400', help: NO_HELP, lessonId: null })).toMatchObject({
      startFen: afterE5,
      moves: ['f1c4'],
    })
  })
})

describe('apiErrorStatus', () => {
  it('reads the HTTP status the API client puts in its errors, and nothing from other errors', () => {
    expect(apiErrorStatus(new Error('API error 404: {"statusCode":404}'))).toBe(404)
    expect(apiErrorStatus(new Error('fetch failed'))).toBeNull()
    expect(apiErrorStatus('nope')).toBeNull()
  })
})
