import type { GamePlatform, GameSpeed, PieceColor, PlayedGame } from '../services/IGameHistorySource'
import type { ReadyMove } from './Repertoire'
import { bandAfter, bandOf, compareRating, lichessRating, type RatingBand, type RatingComparison } from './RatingBand'

// What the student's own games say about their repertoire: how strong they are and what they already
// play. Both are only proposed; the student confirms each.

// The games read for it: enough to see what repeats, few enough for the platform to send in seconds.
export const REPERTOIRE_GAMES = 100
// The rating of today: older games were played by somebody weaker.
export const RATING_GAMES = 20
// Under this the site asks instead of guessing.
export const RATING_MIN_GAMES = 10

export interface RatingRead {
  // The speed the student plays the most, and the median of their last games in it.
  speed: GameSpeed
  rating: number
  games: number
  // The same in Lichess's scale; null outside what was measured (see lichessRating).
  lichess: number | null
  // Which side of it: below, the band is a guess; above, it is not.
  comparison: RatingComparison
  band: RatingBand
}

// `games` come newest first. `current`: the band the student already has, which only changes when the
// rating is well past the limit. Null when there are too few games to say anything.
export function readRating(games: readonly Pick<PlayedGame, 'speed' | 'playerRating'>[], platform: GamePlatform, current: RatingBand | null): RatingRead | null {
  // The daily games of Chess.com have no measured equivalent.
  const rated = games.filter(({ speed }) => platform === 'lichess' || speed !== 'classical')
  const bySpeed = new Map<GameSpeed, number[]>()
  for (const { speed, playerRating } of rated) bySpeed.set(speed, [...(bySpeed.get(speed) ?? []), playerRating])
  const [most] = [...bySpeed].sort(([, a], [, b]) => b.length - a.length)
  if (!most || most[1].length < RATING_MIN_GAMES) return null

  const [speed, ratings] = most
  const last = ratings.slice(0, RATING_GAMES)
  const rating = median(last)
  const same = lichessRating({ platform, speed, rating })
  const band = same === null ? 'UP_TO_1000' : current ? bandAfter(current, same) : bandOf(same)
  const comparison = compareRating({ platform, speed, rating })
  return { speed, rating, games: last.length, lichess: comparison === 'within' ? same : null, comparison, band }
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const half = sorted.length / 2
  return Math.round((sorted[Math.floor(half)] + sorted[Math.ceil(half) - 1]) / 2)
}

// A game replayed: the positions around each move (positionKey), from the first one.
export interface ReplayedGame {
  color: PieceColor
  plies: readonly { before: string; after: string; san: string }[]
}

export interface RepeatedMove {
  color: PieceColor
  // The commonest way to the position in the student's games, SAN from the first move.
  line: string[]
  san: string
  // Played `times` out of the `met` games that got there.
  times: number
  met: number
}

// Twice may be chance.
export const REPEATED_MIN_TIMES = 3
// Confirmed one by one: more than this is a chore. Reading the games again brings the next ones.
export const REPEATED_SHOWN = 8

interface Met {
  key: string
  color: PieceColor
  games: number
  answers: Map<string, number>
  ways: Map<string, { count: number; game: ReplayedGame; ply: number }>
}

// The moves the student repeats where they have no answer yet: the same one in most of the games that
// got to the position. The most met first, so the way to a position comes before what is played there.
export function repeatedMoves(games: readonly ReplayedGame[], answers: Readonly<Record<PieceColor, ReadonlyMap<string, ReadyMove>>>, depth: number): RepeatedMove[] {
  const met = new Map<string, Met>()
  for (const game of games) {
    const first = game.color === 'white' ? 0 : 1
    for (let ply = first; ply < Math.min(game.plies.length, depth * 2); ply += 2) {
      const { before: key, san } = game.plies[ply]
      const id = `${game.color} ${key}`
      const here = met.get(id) ?? { key, color: game.color, games: 0, answers: new Map(), ways: new Map() }
      met.set(id, here)
      here.games++
      here.answers.set(san, (here.answers.get(san) ?? 0) + 1)
      const line = game.plies.slice(0, ply).map((move) => move.san).join(' ')
      here.ways.set(line, { count: (here.ways.get(line)?.count ?? 0) + 1, game, ply })
    }
  }

  const repeated = new Map<string, string>()
  for (const [id, { games: count, answers: played }] of met) {
    const [[san, times]] = [...played].sort(([, a], [, b]) => b - a)
    if (times >= REPEATED_MIN_TIMES && times * 2 > count) repeated.set(id, san)
  }
  // What the student plays there from now on, if they confirm everything.
  const plays = (color: PieceColor, key: string) => answers[color].get(key)?.san ?? repeated.get(`${color} ${key}`)

  return [...met]
    .flatMap(([id, { key, color, games: count, answers: played, ways }]): RepeatedMove[] => {
      const san = repeated.get(id)
      if (!san || answers[color].has(key)) return []
      const [way] = [...ways.values()].sort((a, b) => b.count - a.count)
      const before = way.game.plies.slice(0, way.ply)
      // A position behind a move they no longer play does not come up again.
      if (before.some((move, ply) => (ply % 2 === 0) === (color === 'white') && plays(color, move.before) !== move.san)) return []
      return [{ color, line: before.map((move) => move.san), san, times: played.get(san) ?? 0, met: count }]
    })
    .sort((a, b) => b.met - a.met || a.line.length - b.line.length)
    .slice(0, REPEATED_SHOWN)
}
