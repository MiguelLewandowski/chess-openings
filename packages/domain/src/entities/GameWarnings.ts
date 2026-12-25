// The warnings a game against Bento gives while it is played, and when each one leaves: what a
// coach points at in the first games, says without pointing in the next ones, and then keeps quiet
// about. Finding a mate or a piece in danger on the board is the screen's job; here is only what
// may be said. None of this counts as help: they belong to the ladder (see GameLadder).

export interface WarningHistory {
  // Games of the ladder already over, and the losses at the end of that list.
  games: number
  lossesInARow: number
}

export interface GameWarnings {
  // There is a mate in one: also the piece that gives it, the sentence alone, or the sentence only
  // for who already let a mate go in this game.
  mate: 'piece' | 'sentence' | 'after-miss' | null
  // A piece is lost if the student does nothing about it. `pointed`: the piece is marked, and so are
  // the squares where a lifted piece would be lost. `most`: times in a game, null without a limit.
  danger: { pieces: 'all' | 'heavy'; pointed: boolean; most: number | null } | null
}

// The student's setting: against Bento for as long as they are learning, in every game, or never.
export const WARNING_CHOICES = ['bento', 'always', 'never'] as const
export type WarningChoice = (typeof WARNING_CHOICES)[number]

const SILENT: GameWarnings = { mate: null, danger: null }
const MOST_IN_A_GAME = 3

// `until`: the last game of the ladder in which the warnings are like this.
const STAGES: readonly (GameWarnings & { until: number })[] = [
  { until: 2, mate: 'piece', danger: { pieces: 'all', pointed: true, most: null } },
  { until: 6, mate: 'sentence', danger: { pieces: 'all', pointed: false, most: MOST_IN_A_GAME } },
  { until: 10, mate: 'after-miss', danger: { pieces: 'heavy', pointed: false, most: MOST_IN_A_GAME } },
  { until: Infinity, ...SILENT },
]
const SENTENCES = 1

// Two losses in a row bring back the help there was before.
const LOSSES_TO_GO_BACK = 2
const goesBack = ({ lossesInARow }: WarningHistory) => lossesInARow >= LOSSES_TO_GO_BACK

// `history` is null in a game off the first rungs: whoever plays there is not told anything, unless
// they asked for it.
export function gameWarnings(history: WarningHistory | null, choice: WarningChoice): GameWarnings {
  if (choice === 'never' || (!history && choice === 'bento')) return SILENT
  const reached = history ? STAGES.findIndex((stage) => history.games < stage.until) - (goesBack(history) ? 1 : 0) : STAGES.length
  const { mate, danger } = STAGES[Math.max(0, choice === 'always' ? Math.min(reached, SENTENCES) : reached)]
  return { mate, danger }
}

// "That leaves his king without a move" leaves on its own: after three games won without it.
export const WINS_WITHOUT_STALEMATE = 3

export function warnsOfStalemate(history: WarningHistory | null, choice: WarningChoice, winsWithout: number): boolean {
  if (choice !== 'bento') return choice === 'always'
  return history !== null && (winsWithout < WINS_WITHOUT_STALEMATE || goesBack(history))
}
