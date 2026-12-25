import { ODDS_STARTS, positionKey } from './GameStart'
import { STARTING_FEN } from './LessonBranch'
import { FIRST_OPPONENT, OPPONENT_LEVELS, type OpponentLevel } from './OpponentLevel'
import type { WarningHistory } from './GameWarnings'
import { isFullGame, isUnaidedGame, sparringOutcome, type GameHelp, type SparringOutcome, type SparringRecord } from './SparringGame'

// The free games as a ladder: the opponent gets pieces, and then gets better, as the student wins.
// Strength is never changed in secret: a rung is a position and an opponent, both in sight.

// Bento playing half of the moves without a thought, on the rungs where he gives pieces away.
export const LIGHT_BENTO = 'l300'
export type LadderLevel = typeof LIGHT_BENTO | OpponentLevel
export type LadderPiece = 'p' | 'n' | 'b' | 'r' | 'q'

export interface LadderRung {
  key: string
  level: LadderLevel
  startFen: string
}

export const GAME_LADDER: readonly LadderRung[] = [
  { key: 'first-win', level: LIGHT_BENTO, startFen: ODDS_STARTS.firstWin },
  { key: 'pawns', level: LIGHT_BENTO, startFen: ODDS_STARTS.pawns },
  { key: 'minor-pieces', level: LIGHT_BENTO, startFen: ODDS_STARTS.minorPieces },
  { key: 'no-queen', level: LIGHT_BENTO, startFen: ODDS_STARTS.noQueen },
  { key: 'all-pieces', level: LIGHT_BENTO, startFen: STARTING_FEN },
  ...OPPONENT_LEVELS.map((level) => ({ key: level, level, startFen: STARTING_FEN })),
]

const FIRST_LISTED = GAME_LADDER.findIndex((rung) => rung.level === OPPONENT_LEVELS[0])
const FIRST_FOR_PLAYERS = GAME_LADDER.findIndex((rung) => rung.level === FIRST_OPPONENT)

// The rungs played against Bento, with fewer pieces or with all of them.
export const isBotRung = (rung: number): boolean => rung <= FIRST_LISTED

// The first win ends there: past this many moves of the student it is a draw, to start over.
export const FIRST_WIN_MOVES = 40

export function reachedMoveLimit(startFen: string, studentMoves: number): boolean {
  return positionKey(startFen) === positionKey(ODDS_STARTS.firstWin) && studentMoves >= FIRST_WIN_MOVES
}

// The name the student sees: Bento is Bento, light or not.
export function opponentOf(level: string | null): string | null {
  return level === LIGHT_BENTO ? OPPONENT_LEVELS[0] : level
}

const PIECES: readonly LadderPiece[] = ['p', 'n', 'b', 'r', 'q']

// What the opponent has besides the king, cheapest first.
export function opponentArmy(startFen: string): LadderPiece[] {
  const board = startFen.split(' ')[0]
  return PIECES.flatMap((piece) => Array<LadderPiece>(board.split(piece).length - 1).fill(piece))
}

// What the opponent has on `rung` that the one before did not give him; empty when it is another
// opponent that comes, not more pieces.
export function piecesReceived(rung: number): LadderPiece[] {
  if (rung <= 0 || rung >= GAME_LADDER.length) return []
  const before = opponentArmy(GAME_LADDER[rung - 1].startFen)
  return opponentArmy(GAME_LADDER[rung].startFen).filter((piece) => {
    const at = before.indexOf(piece)
    if (at >= 0) before.splice(at, 1)
    return at < 0
  })
}

export interface LadderGame {
  startFen: string
  level: string | null
  // Null for a game that says nothing: still going on, or left after a few moves.
  outcome: SparringOutcome | null
  unaided: boolean
  // Begun at the end of a lesson: a real game against that opponent, though not from the start.
  fromLesson: boolean
}

export interface RecordedLadderGame extends SparringRecord, GameHelp {
  level: string | null
  lessonId: string | null
}

// A mate received in a few moves is still a loss to learn from; a quick resign is not.
export function toLadderGame(game: RecordedLadderGame): LadderGame {
  const counts = isFullGame(game) || game.ending === 'checkmate'
  return {
    startFen: game.startFen,
    level: game.level,
    outcome: counts ? sparringOutcome(game) : null,
    unaided: isUnaidedGame(game),
    fromLesson: game.lessonId !== null,
  }
}

// The rung a stored game was played on; null for a position redone or an older game without level.
export function rungOf({ startFen, level, fromLesson }: Pick<LadderGame, 'startFen' | 'level' | 'fromLesson'>): number | null {
  const start = positionKey(startFen)
  const index = GAME_LADDER.findIndex((rung, i) => rung.level === level && (positionKey(rung.startFen) === start || (fromLesson && i >= FIRST_LISTED)))
  return index < 0 ? null : index
}

// Which way the rung moved with this game; null when the game, played on another rung, only told
// where the student already was.
export function ladderChange(game: Pick<LadderGame, 'startFen' | 'level' | 'fromLesson'>, { from, place }: { from: number; place: LadderPlace }): 'up' | 'down' | null {
  if (rungOf(game) !== from || place.rung === from) return null
  return place.rung > from ? 'up' : 'down'
}

// What the student played so far also says how much the game still warns them (see GameWarnings).
export interface LadderPlace extends LadderRung, WarningHistory {
  rung: number
  // Wins in a row still missing to go up; 0 on the last rung.
  winsToGo: number
  // The first win of all is over, and is not told again to who plays it once more.
  hasWon: boolean
  // What comes with them: more pieces for the same opponent, or another opponent.
  next: { key: string; level: LadderLevel; receives: LadderPiece[] } | null
}

// Who the student is before the games say it: learning the moves, already knowing them, or nothing
// known yet.
export type PlayerStart = 'zero' | 'knows' | 'unknown'

export function playerStart({ knowsMoves, tutorialLessonDone, openingLessonDone }: { knowsMoves: boolean; tutorialLessonDone: boolean; openingLessonDone: boolean }): PlayerStart {
  if (knowsMoves || openingLessonDone) return 'knows'
  return tutorialLessonDone ? 'zero' : 'unknown'
}

// One win may be luck, two in a row say the rung is behind. The first win of all is enough.
const WINS_TO_CLIMB = 2
const winsAsked = (rung: number) => (rung === 0 ? 1 : WINS_TO_CLIMB)

// Two wins in a row go up a rung, a loss goes down one; a draw, or a win with help, changes nothing.
// A win counts from the student's rung up and a loss from it down: beating someone easier, or losing
// to someone stronger, says nothing new. `games` come oldest first.
//
// It begins at the first win, except for who only ever played the listed opponents, or knows the game
// and has not played yet: they begin where the list did and never go below it. For who is learning
// the moves, losing to the list is what sends them to the first win. Once it is won nobody goes back
// to it: that would take away what the student has just proved.
export function ladderPlace(games: readonly LadderGame[], { from }: { from: PlayerStart }): LadderPlace {
  const played = games.flatMap((game) => {
    const rung = rungOf(game)
    return rung === null || game.outcome === null ? [] : [{ ...game, rung }]
  })
  const onTheList = played.length > 0 ? played.every((game) => game.rung >= FIRST_LISTED) : from === 'knows'
  const listed = from !== 'zero' && onTheList
  const floor = (won: boolean) => (listed ? FIRST_LISTED : won ? 1 : 0)
  const top = GAME_LADDER.length - 1

  let rung = listed ? FIRST_FOR_PLAYERS : 0
  let wins = 0
  let lossesInARow = 0
  let hasWon = false
  for (const game of played) {
    lossesInARow = game.outcome === 'loss' ? lossesInARow + 1 : 0
    hasWon ||= game.outcome === 'win' && game.unaided
    if (game.outcome === 'win' && game.unaided && game.rung >= rung) {
      if (game.rung > rung) [rung, wins] = [game.rung, 0]
      wins += 1
      if (wins >= winsAsked(rung)) [rung, wins] = [Math.min(top, rung + 1), 0]
    } else if (game.outcome === 'loss' && game.rung <= rung) {
      ;[rung, wins] = [Math.max(floor(hasWon), rung - 1), 0]
    }
  }

  const next = GAME_LADDER[rung + 1]
  return {
    ...GAME_LADDER[rung],
    rung,
    winsToGo: next ? winsAsked(rung) - wins : 0,
    games: played.length,
    lossesInARow,
    hasWon,
    next: next ? { key: next.key, level: next.level, receives: piecesReceived(rung + 1) } : null,
  }
}
