import type { SparringOutcome } from './SparringGame'

// The opponents of the free game, from the weakest to the strongest.
export const OPPONENT_LEVELS = ['l400', 'l600', 'l800', 'l1000', 'l1200', 'l1400', 'l1600'] as const
export type OpponentLevel = (typeof OPPONENT_LEVELS)[number]

export const FIRST_OPPONENT: OpponentLevel = 'l600'
// One win can be luck; two say the opponent is no longer a match. The same count, lost in a row,
// says it is too much.
const GAMES_TO_MOVE = 2

export interface LevelGame {
  level: string | null
  outcome: SparringOutcome | null
  unaided: boolean
}

const indexOf = (level: string | null) => OPPONENT_LEVELS.indexOf(level as OpponentLevel)

// Who to play next, so nobody has to pick: the one above the strongest opponent beaten twice
// without help, or the last one played; one step down after two losses in a row to that opponent.
// `games` come newest first.
export function suggestOpponent(games: readonly LevelGame[]): OpponentLevel {
  const known = games.filter((game) => indexOf(game.level) >= 0 && game.outcome !== null)
  if (known.length === 0) return FIRST_OPPONENT

  const wins = (level: OpponentLevel) => known.filter((g) => g.level === level && g.outcome === 'win' && g.unaided).length
  const beaten = Math.max(-1, ...OPPONENT_LEVELS.map((level, index) => (wins(level) >= GAMES_TO_MOVE ? index : -1)))
  const target = Math.max(0, Math.min(OPPONENT_LEVELS.length - 1, beaten >= 0 ? beaten + 1 : indexOf(known[0].level)))

  const latest = known.filter((g) => indexOf(g.level) === target).slice(0, GAMES_TO_MOVE)
  const tooMuch = latest.length === GAMES_TO_MOVE && latest.every((g) => g.outcome === 'loss')
  return OPPONENT_LEVELS[tooMuch ? Math.max(0, target - 1) : target]
}
