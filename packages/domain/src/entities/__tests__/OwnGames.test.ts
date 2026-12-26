import { describe, expect, it } from 'vitest'
import { readRating, repeatedMoves, type ReplayedGame } from '../OwnGames'
import type { ReadyMove } from '../Repertoire'
import type { GameSpeed } from '../../services/IGameHistorySource'

const played = (count: number, playerRating: number, speed: GameSpeed = 'blitz') => Array.from({ length: count }, () => ({ speed, playerRating }))

describe('readRating', () => {
  it('asks instead of guessing under ten games, however many there are in other speeds', () => {
    expect(readRating(played(9, 1500), 'lichess', null)).toBeNull()
    expect(readRating([...played(9, 1500), ...played(8, 1600, 'rapid')], 'lichess', null)).toBeNull()
    expect(readRating([], 'chesscom', null)).toBeNull()
    expect(readRating(played(10, 1500), 'lichess', null)).toMatchObject({ rating: 1500, games: 10, band: 'FROM_1400' })
  })

  it('takes the median of the last twenty in the speed played the most', () => {
    // One lost streak in the middle does not move it, and the old games are of a weaker player.
    const games = [...played(12, 1430), ...played(8, 1100), ...played(30, 900), ...played(15, 1900, 'rapid')]
    expect(readRating(games, 'lichess', null)).toEqual({ speed: 'blitz', rating: 1430, games: 20, lichess: 1430, comparison: 'within', band: 'FROM_1400' })
  })

  it('brings Chess.com to the scale of Lichess, and leaves its daily games out', () => {
    expect(readRating(played(20, 900), 'chesscom', null)).toMatchObject({ rating: 900, lichess: 1360, band: 'FROM_1000' })
    expect(readRating(played(20, 900, 'classical'), 'chesscom', null)).toBeNull()
    // Weaker than anybody measured: the first band, with nothing said about Lichess.
    expect(readRating(played(20, 400), 'chesscom', null)).toMatchObject({ lichess: null, comparison: 'below', band: 'UP_TO_1000' })
    // Stronger than anybody measured: the last band, and no number either.
    expect(readRating(played(20, 3000), 'chesscom', null)).toMatchObject({ lichess: 2745, comparison: 'within', band: 'FROM_1800' })
    expect(readRating(played(20, 3431), 'chesscom', null)).toMatchObject({ lichess: null, comparison: 'above', band: 'FROM_1800' })
  })

  it('only leaves the band of the student when the rating is well past it', () => {
    expect(readRating(played(20, 1430), 'lichess', 'FROM_1000')?.band).toBe('FROM_1000')
    expect(readRating(played(20, 1450), 'lichess', 'FROM_1000')?.band).toBe('FROM_1400')
    expect(readRating(played(20, 1360), 'lichess', 'FROM_1400')?.band).toBe('FROM_1400')
  })
})

// A position is named by the moves to it, sorted, so two orders meet as they do on the board.
const game = (color: 'white' | 'black', line: string): ReplayedGame => {
  const moves = line.split(' ')
  const at = (ply: number) => moves.slice(0, ply).sort().join(' ')
  return { color, plies: moves.map((san, ply) => ({ san, before: at(ply), after: at(ply + 1) })) }
}
const times = <T,>(count: number, value: T): T[] => Array.from({ length: count }, () => value)
const own = (san: string): ReadyMove => ({ san, next: '', from: 'own', moveId: san })
const NONE = { white: new Map<string, ReadyMove>(), black: new Map<string, ReadyMove>() }

describe('repeatedMoves', () => {
  it('proposes what is played in most of the games that got there, the way before what comes after', () => {
    const games = [...times(4, game('white', 'e4 e5 Nf3')), ...times(1, game('white', 'e4 e5 Bc4')), ...times(3, game('white', 'e4 c5 Nf3'))]
    expect(repeatedMoves(games, NONE, 4)).toEqual([
      { color: 'white', line: [], san: 'e4', times: 8, met: 8 },
      { color: 'white', line: ['e4', 'e5'], san: 'Nf3', times: 4, met: 5 },
      { color: 'white', line: ['e4', 'c5'], san: 'Nf3', times: 3, met: 3 },
    ])
  })

  it('proposes nothing where the student hesitates or was only twice', () => {
    expect(repeatedMoves([...times(3, game('black', 'e4 e5')), ...times(3, game('black', 'e4 c5'))], NONE, 4)).toEqual([])
    expect(repeatedMoves(times(2, game('black', 'e4 e5')), NONE, 4)).toEqual([])
  })

  it('keeps to positions without an answer, and to the ones the repertoire still gets to', () => {
    const games = times(5, game('white', 'd4 d5 c4'))
    expect(repeatedMoves(games, { ...NONE, white: new Map([['', own('d4')]]) }, 4).map((move) => move.san)).toEqual(['c4'])
    // They play 1.e4 now: what followed 1.d4 does not come up.
    expect(repeatedMoves(games, { ...NONE, white: new Map([['', own('e4')]]) }, 4)).toEqual([])
  })

  it('looks only at the first moves, and adds up two orders of the same position', () => {
    expect(repeatedMoves(times(5, game('black', 'd4 d5 c4 e6')), NONE, 1).map((move) => move.san)).toEqual(['d5'])
    const met = repeatedMoves([...times(2, game('white', 'd4 d5 c4 e6 Nc3')), ...times(3, game('white', 'd4 e6 c4 d5 Nc3'))], NONE, 4)
    expect(met.find((move) => move.san === 'Nc3')).toMatchObject({ line: ['d4', 'e6', 'c4', 'd5'], times: 5, met: 5 })
  })
})
