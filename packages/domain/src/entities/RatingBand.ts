import type { GamePlatform, GameSpeed } from '../services/IGameHistorySource'

// The four groups of players a repertoire is measured for, in Lichess ratings. What people play
// changes with them, so the same course puts a different answer first for each.
export const RATING_BANDS = ['UP_TO_1000', 'FROM_1000', 'FROM_1400', 'FROM_1800'] as const
export type RatingBand = (typeof RATING_BANDS)[number]

export const isBandAbove = (band: RatingBand, other: RatingBand): boolean => RATING_BANDS.indexOf(band) > RATING_BANDS.indexOf(other)

// CHOSEN: the student said it. GAMES: read from their games.
export const RATING_BAND_SOURCES = ['CHOSEN', 'GAMES'] as const
export type RatingBandSource = (typeof RATING_BAND_SOURCES)[number]

// Who has not said anything yet: the band can be changed on the same page.
export const DEFAULT_RATING_BAND: RatingBand = 'FROM_1000'

// The rating a band starts at.
export const BAND_FLOOR: Readonly<Record<RatingBand, number>> = { UP_TO_1000: 0, FROM_1000: 1000, FROM_1400: 1400, FROM_1800: 1800 }

// Without this slack, a player around 1400 would get another list every week.
export const BAND_SLACK = 50

// How many of the student's first moves are looked at: the further up, the longer people follow
// what they know.
export const BAND_DEPTH: Readonly<Record<RatingBand, number>> = { UP_TO_1000: 3, FROM_1000: 4, FROM_1400: 5, FROM_1800: 6 }

export function isRatingBand(value: string): value is RatingBand {
  return (RATING_BANDS as readonly string[]).includes(value)
}

export function bandOf(rating: number): RatingBand {
  return [...RATING_BANDS].reverse().find((band) => rating >= BAND_FLOOR[band]) ?? 'UP_TO_1000'
}

export function nextBand(band: RatingBand): RatingBand | null {
  return RATING_BANDS[RATING_BANDS.indexOf(band) + 1] ?? null
}

// The band of someone who already has one: it only changes when the rating is past the limit by the
// slack, up or down.
export function bandAfter(current: RatingBand, rating: number): RatingBand {
  const [low, high] = [bandOf(rating - BAND_SLACK), bandOf(rating + BAND_SLACK)]
  const at = (band: RatingBand) => RATING_BANDS.indexOf(band)
  if (at(low) > at(current)) return low
  if (at(high) < at(current)) return high
  return current
}

// Chess.com and Lichess ratings of the same players. Source: chessgoals.com/rating-comparison, table
// of July 2026. Half of the players are within 70 points of the blitz column and 90 of the rapid
// one, so what comes out of here is always shown as "about".
// [Chess.com blitz, Chess.com rapid, Lichess blitz, Lichess rapid]
const COMPARISON: readonly (readonly [number, number, number, number])[] = [
  [500, 815, 1090, 1290],
  [600, 905, 1160, 1360],
  [700, 995, 1225, 1425],
  [800, 1085, 1290, 1490],
  [900, 1170, 1360, 1555],
  [1000, 1255, 1425, 1615],
  [1100, 1340, 1490, 1680],
  [1200, 1420, 1555, 1740],
  [1300, 1500, 1620, 1795],
  [1400, 1580, 1685, 1850],
  [1500, 1655, 1755, 1905],
  [1600, 1730, 1820, 1960],
  [1700, 1800, 1885, 2015],
  [1800, 1870, 1950, 2065],
  [1900, 1935, 2015, 2115],
  [2000, 1995, 2080, 2165],
  [2200, 2110, 2210, 2260],
  [2400, 2215, 2340, 2355],
  [2600, 2300, 2475, 2445],
  [2800, 2375, 2610, 2530],
  [3000, 2430, 2745, 2615],
]

const COLUMNS: Readonly<Partial<Record<GameSpeed, readonly [chesscom: number, lichess: number]>>> = { blitz: [0, 2], rapid: [1, 3] }

// The same strength in Lichess's scale, at the same speed. Null when nobody measured it: below the
// table, or the daily games of Chess.com.
export function lichessRating({ platform, speed, rating }: { platform: GamePlatform; speed: GameSpeed; rating: number }): number | null {
  if (platform === 'lichess') return rating
  const columns = COLUMNS[speed]
  const same = columns && converted(rating, ...columns)
  return same == null ? null : Math.round(same)
}

// Where a rating falls in what was measured. 'below': the band is a guess. 'above': the band is
// certain and only the number is not, as lichessRating stops at the last row.
export type RatingComparison = 'below' | 'within' | 'above'

export function compareRating({ platform, speed, rating }: { platform: GamePlatform; speed: GameSpeed; rating: number }): RatingComparison {
  if (lichessRating({ platform, speed, rating }) === null) return 'below'
  const columns = COLUMNS[speed]
  return platform === 'chesscom' && columns && rating > COMPARISON[COMPARISON.length - 1][columns[0]] ? 'above' : 'within'
}

// The band in Chess.com ratings, for who only knows theirs there: halfway between blitz and rapid,
// to the nearest 50. Null when the whole band is under what was measured; a band that only starts
// there begins at the first row.
export function chesscomRange(band: RatingBand): { from: number; to: number | null } | null {
  const above = nextBand(band)
  const to = above && chesscomRating(BAND_FLOOR[above])
  if (above && to === null) return null
  return { from: chesscomRating(BAND_FLOOR[band]) ?? COMPARISON[0][0], to }
}

function chesscomRating(lichess: number): number | null {
  const [blitz, rapid] = [converted(lichess, 2, 0), converted(lichess, 3, 1)]
  return blitz === null || rapid === null ? null : Math.round((blitz + rapid) / 2 / 50) * 50
}

// A straight line between the two rows around it. Null under the first one.
function converted(rating: number, from: number, to: number): number | null {
  if (rating < COMPARISON[0][from]) return null
  const above = COMPARISON.findIndex((row) => row[from] >= rating)
  if (above < 0) return COMPARISON[COMPARISON.length - 1][to]
  const high = COMPARISON[above]
  if (high[from] === rating) return high[to]
  const low = COMPARISON[above - 1]
  return low[to] + ((rating - low[from]) / (high[from] - low[from])) * (high[to] - low[to])
}
