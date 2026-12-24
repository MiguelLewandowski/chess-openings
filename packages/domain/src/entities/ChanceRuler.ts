// Whether an opening's score differs from what the ratings predict by more than luck.
//
// One opening alone would be a plain significance test, but the diagnosis looks at every opening
// the player has: with six of them, a loose bar finds a "weakness" in most players who have none.
// So the bar is on the whole reading, not on each opening (Holm's correction): a player whose
// true strength is exactly their rating hears any claim at all, good or bad, at most 5% of the
// time. The tail is counted exactly, game by game, because 8 to 20 games are too few for the
// bell curve.

// 2.5% for "below" and 2.5% for "above": together, the 5% of the promise. It also leaves room for
// what the ratings do not know (White's first-move edge, a month in bad form).
export const FALSE_CLAIM_RATE = 0.025

export type ChanceVerdict = 'below' | 'above' | 'chance'

export interface ScoredGames {
  // Expected score of each game (Elo), from 0 to 1.
  expected: number[]
  // Points made in them: a win is 1, a draw half.
  points: number
}

// Chance of each number of wins when every game is an independent win-or-lose with its own odds.
function winDistribution(expected: number[]): number[] {
  let chances = [1]
  for (const e of expected) {
    const next = new Array<number>(chances.length + 1).fill(0)
    chances.forEach((chance, wins) => {
      next[wins] += chance * (1 - e)
      next[wins + 1] += chance * e
    })
    chances = next
  }
  return chances
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

// A half point rounds toward the prediction, and draws spread less than win-or-lose: both only
// make the test slower to speak.
const chanceOfAtMost = (chances: number[], points: number) => sum(chances.slice(0, Math.ceil(points) + 1))
const chanceOfAtLeast = (chances: number[], points: number) => sum(chances.slice(Math.floor(points)))

// Holm: the smallest chance must pass the bar divided by the openings looked at, the next one by
// one opening less, and so on until one fails.
function beyondLuck(chances: number[]): Set<number> {
  const order = chances.map((chance, index) => ({ chance, index })).sort((a, b) => a.chance - b.chance)
  const passed = new Set<number>()
  for (const [rank, { chance, index }] of order.entries()) {
    if (chance > FALSE_CLAIM_RATE / (order.length - rank)) break
    passed.add(index)
  }
  return passed
}

/** The verdict of each opening, judged together. Openings with too few games should not come in. */
export function chanceVerdicts(openings: ScoredGames[]): ChanceVerdict[] {
  const distributions = openings.map(({ expected }) => winDistribution(expected))
  const below = beyondLuck(openings.map(({ points }, i) => chanceOfAtMost(distributions[i], points)))
  const above = beyondLuck(openings.map(({ points }, i) => chanceOfAtLeast(distributions[i], points)))
  return openings.map((_, i) => (below.has(i) ? 'below' : above.has(i) ? 'above' : 'chance'))
}
