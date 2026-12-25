import type { PieceColor } from '../services/IGameHistorySource'
import { STARTING_FEN } from './LessonBranch'
import { positionKey } from './GameStart'

// How far the student's repertoire goes against what people really play, and the position worth an
// answer next. The rules of chess are not needed here: each counted move already says which
// position it leads to.

export interface CountedMove {
  san: string
  games: number
  // The position after it (positionKey).
  next: string
}

// What players of one rating band did in a position. Public data, tied to nobody.
export interface PositionFrequency {
  key: string
  games: number
  // Pawns the players of the band give away here on average, against the best move, each move
  // counted as COST_CAP at most. Null: nobody evaluated the position.
  cost: number | null
  moves: readonly CountedMove[]
}

// A position the student gets to and has no answer for.
export interface RepertoireGap {
  key: string
  // The commonest way to it from the first move, SAN.
  line: readonly string[]
  // Which move of the student's is missing: 1 is the first.
  moveNumber: number
  // The part of the student's games with this side that gets there, 0–1.
  reach: number
  cost: number | null
  // Games counted in the position: how much the numbers can be trusted.
  games: number
}

export interface RepertoireReading {
  // ready[n]: the part of the games in which the first n moves of the student have an answer.
  ready: readonly number[]
  gaps: readonly RepertoireGap[]
  // chosen[n]: what the student plays as their nth move, each with the commonest position it answers.
  chosen: readonly ReadonlyMap<string, string>[]
  // Positions the walk stopped at because nobody counted what is played there.
  uncounted: readonly string[]
}

// Below this a position says nothing about what people play.
export const COUNTED_MIN_GAMES = 100
// From here on a share can be shown as a number: at 5%, 95% of the samples fall within 1.4 points.
export const SHARE_SHOWN_MIN_GAMES = 1000

export type DataVolume = 'enough' | 'few' | 'too-few'

export function dataVolume(games: number): DataVolume {
  if (games >= SHARE_SHOWN_MIN_GAMES) return 'enough'
  return games >= COUNTED_MIN_GAMES ? 'few' : 'too-few'
}

interface Stop {
  reach: number
  line: readonly string[]
  // The reach of `line` alone.
  lineReach: number
}

// Every game the student can have when they play their repertoire, weighted by how often the other
// side goes there. Move orders that meet in a position are added up: 3...e6 against the London is
// 1 in 43 by one order and 1 in 27 by all of them.
export function readRepertoire(params: {
  color: PieceColor
  depth: number
  frequencies: ReadonlyMap<string, PositionFrequency>
  answers: ReadonlyMap<string, { san: string; next: string }>
}): RepertoireReading {
  const { color, depth, frequencies, answers } = params
  const ready = [1]
  const gaps = new Map<string, RepertoireGap & { lineReach: number }>()
  const uncounted = new Set<string>()
  const chosen: ReadonlyMap<string, string>[] = [new Map()]
  let stops = new Map<string, Stop>([[positionKey(STARTING_FEN), { reach: 1, line: [], lineReach: 1 }]])

  const theirMoves = () => {
    const after = new Map<string, Stop>()
    for (const [key, stop] of stops) {
      const counted = frequencies.get(key)
      if (!counted || counted.games < COUNTED_MIN_GAMES) {
        uncounted.add(key)
        continue
      }
      for (const { san, games, next } of counted.moves) meet(after, next, stop, san, games / counted.games)
    }
    stops = after
  }

  for (let moveNumber = 1; moveNumber <= depth; moveNumber++) {
    if (color === 'black') theirMoves()
    const after = new Map<string, Stop>()
    const here = new Map<string, string>()
    let answered = 0
    for (const [key, stop] of [...stops].sort(([, a], [, b]) => b.reach - a.reach)) {
      const answer = answers.get(key)
      if (answer) {
        answered += stop.reach
        if (!here.has(answer.san)) here.set(answer.san, key)
        meet(after, answer.next, stop, answer.san, 1)
        continue
      }
      const known = gaps.get(key)
      const counted = frequencies.get(key)
      const shown = known && known.lineReach >= stop.lineReach ? known : { line: stop.line, moveNumber, lineReach: stop.lineReach }
      gaps.set(key, {
        key,
        line: shown.line,
        moveNumber: shown.moveNumber,
        lineReach: shown.lineReach,
        reach: (known?.reach ?? 0) + stop.reach,
        cost: counted?.cost ?? null,
        games: counted?.games ?? 0,
      })
    }
    ready.push(answered)
    chosen.push(here)
    stops = after
    // What comes after the last move looked at is nobody's gap.
    if (color === 'white' && moveNumber < depth) theirMoves()
  }

  return { ready, gaps: rankGaps([...gaps.values()].map(({ lineReach: _lineReach, ...gap }) => gap)), chosen, uncounted: [...uncounted] }
}

function meet(stops: Map<string, Stop>, key: string, from: Stop, san: string, share: number): void {
  const reach = from.reach * share
  const lineReach = from.lineReach * share
  const known = stops.get(key)
  if (!known) stops.set(key, { reach, line: [...from.line, san], lineReach })
  else stops.set(key, { reach: known.reach + reach, ...(lineReach > known.lineReach ? { line: [...from.line, san], lineReach } : { line: known.line, lineReach: known.lineReach }) })
}

// One in 30 games with a side: about once a month for who plays 60 games in it.
export const ESSENTIAL_MIN_REACH = 1 / 30
// Rarer than this is not worth a place in the list.
export const LISTED_MIN_REACH = 1 / 100

export const isEssential = ({ reach }: { reach: number }): boolean => reach >= ESSENTIAL_MIN_REACH

// Having no answer costs time and confidence even where every move will do.
export const NO_ANSWER_COST = 0.3
// The most one move can add to the average cost, in pawns: a rare blunder must not decide it.
export const COST_CAP = 3

export function gapWeight({ reach, cost }: { reach: number; cost: number | null }): number {
  return reach * (NO_ANSWER_COST + (cost ?? 0))
}

// The essential ones first, so "this is what you will meet the most" stays true; then by weight;
// then what comes earlier in the game.
export function rankGaps(gaps: readonly RepertoireGap[]): RepertoireGap[] {
  return gaps
    .filter(({ reach }) => reach >= LISTED_MIN_REACH)
    .sort((a, b) => Number(isEssential(b)) - Number(isEssential(a)) || gapWeight(b) - gapWeight(a) || a.line.length - b.line.length)
}

// What is not essential in this band and is in the other one: what to look at "when you climb", and
// what became common for who just did.
export function becomesEssential(here: readonly RepertoireGap[], above: readonly RepertoireGap[]): RepertoireGap[] {
  const already = new Set(here.filter(isEssential).map(({ key }) => key))
  return above.filter((gap) => isEssential(gap) && !already.has(gap.key))
}

// The student's next opponents, one pawn each.
export const OPPONENTS = 20

// Whole opponents only: two thirds of one is not somebody the student is ready for. The hair on top
// keeps 0.4 * 20 from coming out as 7.
const wholeOpponents = (part: number): number => Math.min(OPPONENTS, Math.floor(part * OPPONENTS + 1e-9))

// The opponents the student has an answer for in every move looked at: the pawns that got to the end.
export const readyOpponents = (ready: readonly number[]): number => wholeOpponents(ready[ready.length - 1] ?? 0)

// How many squares each pawn has climbed: one for each move of the student's that is ready against
// that opponent, the best prepared first.
export function opponentPawns(ready: readonly number[]): number[] {
  const climbed = ready.slice(1).map(wholeOpponents)
  return Array.from({ length: OPPONENTS }, (_, pawn) => climbed.filter((count) => pawn < count).length)
}

// The pawns that climb one square once the gap is answered. A gap rarer than one opponent in 20 may
// move none on its own: then it is the next one in line, and an answer to come moves it.
export function gapPawns(ready: readonly number[], { moveNumber, reach }: Pick<RepertoireGap, 'moveNumber' | 'reach'>): { pawns: number[]; climbs: boolean } {
  const now = ready[moveNumber] ?? 0
  const [before, after] = [wholeOpponents(now), wholeOpponents(now + reach)]
  const climbs = after > before
  const last = climbs ? after : Math.min(before + 1, OPPONENTS)
  return { pawns: Array.from({ length: last - before }, (_, i) => before + i), climbs }
}

// The side a page opens on: the one the student already plays, since a hole in it is what they
// notice; then the heavier gap. Who has nothing yet starts with Black, where the first question is
// about the opponents and not about taste.
export function sideToOpen(sides: Readonly<Record<PieceColor, { started: boolean; gap: Pick<RepertoireGap, 'reach' | 'cost'> | undefined }>>): PieceColor {
  const { white, black } = sides
  if (white.started !== black.started) {
    const [mine, other]: PieceColor[] = white.started ? ['white', 'black'] : ['black', 'white']
    return sides[mine].gap ? mine : other
  }
  if (!white.started || !white.gap) return 'black'
  return black.gap && gapWeight(black.gap) >= gapWeight(white.gap) ? 'black' : 'white'
}
