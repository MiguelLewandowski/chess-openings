import type { PlayChallenge } from '../entities/Challenge'
import {
  apart,
  attacked,
  BISHOP,
  doStep,
  fileOf,
  inCheck,
  keyOf,
  KING,
  KNIGHT,
  legalSteps,
  nameOf,
  NEAR,
  onBoard,
  PAWN,
  QUEEN,
  rankOf,
  readBoard,
  rivalSteps,
  ROOK,
  undoStep,
  type CoachBoard,
  type Step,
} from './board'

// The arrow for who is stuck in a game to a goal. The rival is simple and its rule is known, so
// looking a few moves ahead against that rule finds the way without an engine. Null when there is
// no sure advice to give, which is better than a wrong one.

export interface Advice {
  from: string
  to: string
}

interface Way {
  step: Step
  worth: number
}

type Terms = Pick<PlayChallenge, 'goal' | 'rival'>

// Everything is measured in moves of the student, less being better.
const LOST = 1000
// Walking back to a position already left.
const CIRCLE = 200
// What a lost game costs when the rival has to stumble on it.
const UNLUCKY = 15
// Where looking ahead stops: positions looked at, and time, whichever comes first.
const MAX_POSITIONS = 12_000
// What a slow phone gets through in that time.
const FEW_POSITIONS = 3_000
const MAX_MS = 28
const MAX_DEPTH = 8

// `seen`: the positions the student has already left, not to walk in circles.
export function adviseMove(terms: Terms, fen: string, seen: readonly string[], clock = Date.now): Advice | null {
  const student = fen.split(' ')[1] as 'w' | 'b'
  const board = readBoard(fen, student)
  const step = findWay(terms, board, new Set(seen.map((position) => keyOf(readBoard(position, student)))), clock)
  return step && { from: nameOf(board, step.from), to: nameOf(board, step.to) }
}

// Follows the arrow from the start to the goal: how many moves it took, or null when it did not
// get there. `random` returns numbers in [0, 1), and draws what the rival answers.
export function followArrow(terms: Terms, fen: string, limit: number, random: () => number): number | null {
  const board = readBoard(fen, fen.split(' ')[1] as 'w' | 'b')
  const left = new Set<string>()
  for (let moves = 1; moves <= limit; moves++) {
    // The clock stands still: a busy machine must not change the verdict.
    const step = findWay(terms, board, left, () => 0, FEW_POSITIONS)
    if (!step) return null
    doStep(board, step)
    left.add(keyOf(board))
    const options = legalSteps(board, -1)
    const end = endOf(board, terms, step, options)
    if (end) return end === 'won' ? moves : null
    const answers = rivalSteps(board, terms.rival, options)
    const answer = answers[Math.floor(random() * answers.length)]
    if (answer && kingTakes(board, answer)) return null
    if (answer) doStep(board, answer)
  }
  return null
}

function findWay(terms: Terms, board: CoachBoard, left: ReadonlySet<string>, clock: () => number, most = MAX_POSITIONS): Step | null {
  const search = new Search(terms, board, clock, most)
  const options = legalSteps(board, 1).map((step) => {
    doStep(board, step)
    const circle = left.has(keyOf(board)) ? CIRCLE : 0
    undoStep(board, step)
    return { step, circle, worth: 0 }
  })
  let best: Way | null = null
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    let found: Way | null = null
    for (const option of options) {
      option.worth = search.after(option.step, depth, (found?.worth ?? Infinity) - option.circle) + option.circle
      if (search.isOver) break
      if (!found || option.worth < found.worth) found = { step: option.step, worth: option.worth }
    }
    if (search.isOver && best) break
    best = found
    // Nothing shorter is left to find: a way this long is certain.
    if (!best || best.worth <= depth) break
    // The most promising first: the others are then given up on sooner.
    options.sort((a, b) => a.worth - b.worth)
  }
  return best && best.worth < CIRCLE ? best.step : null
}

// How the student's move ends the game, if it does. `options`: what the rival has to answer with.
function endOf(board: CoachBoard, { goal, rival }: Terms, step: Step, options: readonly Step[]): 'won' | 'lost' | null {
  if (options.length === 0) {
    if (inCheck(board, -1)) return 'won'
    if (goal === 'mate' || rival !== 'still') return 'lost'
  }
  if (goal === 'promote') return step.promotes ? 'won' : null
  return goal === 'capture-all' && !board.squares.some((piece) => piece < 0 && piece !== -KING) ? 'won' : null
}

// The king taking a piece ends the game, as the page has it.
const kingTakes = (board: CoachBoard, answer: Step) => answer.taken !== 0 && answer.from === board.prey

class Search {
  isOver = false
  private readonly known = new Map<string, number>()
  private positions = 0
  private readonly end: number

  constructor(
    private readonly terms: Terms,
    private readonly board: CoachBoard,
    private readonly clock: () => number,
    private readonly most: number,
  ) {
    this.end = clock() + MAX_MS
  }

  // Moves to the goal once this one is played, against the answer that spoils it most. A result
  // of `bound` or more only says that there is something as good.
  after(step: Step, depth: number, bound: number): number {
    const { board } = this
    doStep(board, step)
    const worth = this.judge(step, depth, bound)
    undoStep(board, step)
    return worth
  }

  // Only luck tells what a rival at random does: what counts is the average. Not in a mate, where
  // one chance in eight of losing the queen is the game.
  private get byLuck(): boolean {
    return this.terms.rival === 'random' && this.terms.goal !== 'mate'
  }

  private judge(step: Step, depth: number, bound: number): number {
    const { board, terms } = this
    const options = legalSteps(board, -1)
    const end = endOf(board, terms, step, options)
    if (end) return end === 'won' ? 1 : LOST
    const answers = rivalSteps(board, terms.rival, options)
    let worst = 0
    let sum = 0
    for (const answer of answers) {
      const worth = 1 + (answer ? this.reply(answer, depth, bound - 1) : this.best(depth - 1, bound - 1))
      worst = Math.max(worst, worth)
      sum += Math.min(worth, UNLUCKY)
      if (this.byLuck ? sum / answers.length >= bound : worst >= bound) break
    }
    return this.byLuck ? sum / answers.length : worst
  }

  private reply(answer: Step, depth: number, bound: number): number {
    const { board } = this
    if (kingTakes(board, answer)) return LOST
    doStep(board, answer)
    const worth = this.best(depth - 1, this.byLuck ? Infinity : bound)
    undoStep(board, answer)
    return worth
  }

  // The best the student can do from here.
  private best(depth: number, bound: number): number {
    const { board, terms } = this
    if (this.isOver) return LOST
    if (++this.positions >= this.most || (this.positions % 64 === 0 && this.clock() > this.end)) this.isOver = true
    const key = depth + keyOf(board)
    const known = this.known.get(key)
    if (known !== undefined) return known
    if (depth === 0) {
      const worth = estimate(board, terms)
      this.known.set(key, worth)
      return worth
    }
    let best = LOST
    // Taking and promoting first: that is where the short ways are.
    const steps = legalSteps(board, 1).sort((a, b) => Number(b.promotes) - Number(a.promotes) || Math.abs(b.taken) - Math.abs(a.taken))
    for (const step of steps) {
      best = Math.min(best, this.after(step, depth, Math.min(best, bound)))
      if (best <= 1 || this.isOver) break
    }
    if (!this.isOver && best < bound) this.known.set(key, best)
    return best
  }
}

// ── How far the goal looks from a position, the student to move ──
// Always over one move: only what was really seen counts as a sure way.

function estimate(board: CoachBoard, { goal, rival }: Terms): number {
  const { squares, prey } = board
  const own: number[] = []
  const targets: number[] = []
  let material = 0
  let against = 0
  for (let square = 0; square < 120; square++) {
    const piece = squares[square]
    if (piece > 0 && piece !== KING) {
      own.push(square)
      material += WEIGHT[piece]
    }
    if (piece < 0 && square !== prey) {
      targets.push(square)
      against += WEIGHT[-piece]
    }
  }
  // What is left on the board only breaks ties: it is worth keeping, not hoarding.
  const lost = -material / 100
  if (goal === 'promote') return lost + pawnsTo(board, own)
  // Against more than one's own pieces only a way seen to the end is sure.
  if (rival !== 'still' && material < against) return LOST
  if (goal === 'capture-all') return lost + targets.reduce((sum, target) => sum + 1 + reach(board, own, target) + (rival !== 'still' && attacked(board, target, -1) ? 1 : 0), 1)
  const heavy = own.filter((square) => squares[square] === ROOK || squares[square] === QUEEN)
  const others = targets.length * 2
  if (heavy.length > 1) return lost + others + ladder(board, heavy)
  if (heavy.length === 1) return lost + others + 10 + room(board, heavy[0])
  return own.some((square) => squares[square] === PAWN) ? lost + others + 40 + pawnsTo(board, own) : LOST
}

const WEIGHT = [0, 1, 3, 3, 5, 9, 0]

// The pawn nearest to the end is the one that counts; the others, a little, so that they come up
// while the way of the first is shut.
function pawnsTo(board: CoachBoard, own: number[]): number {
  const { squares, prey } = board
  let first = LOST
  let sum = 0
  for (const from of own) {
    if (squares[from] !== PAWN) continue
    let moves = 7 - rankOf(from) - (rankOf(from) === 1 ? 1 : 0)
    for (let ahead = from + 16; onBoard(ahead); ahead += 16) {
      if (squares[ahead] !== 0) moves += ahead === prey ? 1 : 3
      else if (apart(ahead, prey) === 1 && !attacked(board, ahead, 1)) moves += 1
    }
    first = Math.min(first, moves)
    sum += moves
  }
  return first === LOST ? LOST : first + 1 + sum / 20
}

// Moves until some piece takes what stands on `target`.
function reach(board: CoachBoard, own: number[], target: number): number {
  if (attacked(board, target, 1)) return 0
  let nearest = Math.max(1, apart(board.king, target) - 1)
  for (const from of own) {
    const kind = board.squares[from]
    if (kind === ROOK || kind === QUEEN) nearest = Math.min(nearest, 1)
    else if (kind === BISHOP && ((fileOf(from) + rankOf(from) + fileOf(target) + rankOf(target)) & 1) === 0) nearest = Math.min(nearest, 1)
    else if (kind === KNIGHT) nearest = Math.min(nearest, jumps(from, target) - 1)
  }
  return nearest
}

// How many jumps a knight takes on an open board, near enough.
function jumps(from: number, to: number): number {
  const across = Math.abs(fileOf(from) - fileOf(to))
  const up = Math.abs(rankOf(from) - rankOf(to))
  const least = Math.max(Math.ceil(Math.max(across, up) / 2), Math.ceil((across + up) / 3))
  if (across + up === 1) return 3
  if (across === 2 && up === 2) return 4
  return least + ((least + across + up) & 1)
}

// The ladder: one piece shuts the line behind the king, the other checks on the king's own, and
// so on to the edge. One check a line, plus what is still to be put in place. Counting it this
// way is what makes the arrow teach the ladder, and not some other mate.
function ladder({ prey }: CoachBoard, heavy: number[]): number {
  let least = Infinity
  for (const [line, side] of [[rankOf, fileOf], [fileOf, rankOf]]) {
    for (const up of [true, false]) {
      const height = (square: number) => (up ? line(square) : 7 - line(square))
      const king = height(prey)
      const fence = heavy.filter((square) => height(square) === king - 1)
      let moves = 8 - king
      if (fence.length === 0) moves += heavy.some((square) => height(square) < king) ? 1 : 2
      // A piece within the king's reach has to run to the far side first.
      const close = heavy.reduce((sum, square) => sum + Math.max(0, 3 - Math.abs(side(square) - side(prey))) / 2, 0)
      moves += close
      least = Math.min(least, moves + 1)
    }
  }
  return least
}

// The lone king against one piece and the king: the squares it can still get to, then how near
// the student's king is, then the piece out of its reach.
const SMALL_ROOM = 3

function room(board: CoachBoard, piece: number): number {
  const { squares, prey, king } = board
  // The king does not stop a line: running along it is no way out.
  squares[prey] = 0
  const reached = new Set([prey])
  for (const square of reached) for (const step of NEAR) if (onBoard(square + step) && !reached.has(square + step) && !attacked(board, square + step, 1)) reached.add(square + step)
  squares[prey] = -KING
  return Math.max(reached.size - 1, SMALL_ROOM) + apart(king, prey) * 0.12 - Math.min(4, apart(piece, prey)) * 0.04
}
