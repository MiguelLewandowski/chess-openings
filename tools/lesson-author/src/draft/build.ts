import { positionKey } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { moveLabel, moveNumberOf, sideToMove } from '../chess/notation'
import { materialFor } from '../chess/facts'
import type { Color } from '../chess/types'
import { clampedCp, measurePosition, pendingAnswer, type Explorer } from '../measure'
import type { Engine } from '../sources/engine'

// Builds an opening repertoire from data instead of memory. The author says how many answers
// the student will learn (the budget); the program spends them where games actually go:
// - it always answers next the position the student will meet most often, adding up the move
//   orders that lead to it;
// - our move comes from the approved repertoire (`base`), then from the opening's scheme
//   (`system`), then from the engine, preferring what masters play among moves about as good.
//   Once the opponent has gone wrong, always the engine's best;
// - the main line of each lesson goes on until the student can play alone, and castles on the
//   way out when that is a good move (`finish`).
// No language model is involved: every move comes from the engine or from real games.

export type MoveOrigin = 'base' | 'system' | 'engine' | 'punishment'

export interface DraftNode {
  san: string
  color: Color
  moveNumber: number
  fenBefore: string
  fenAfter: string
  children: DraftNode[]
  // Opponent moves: how often it is played in its position (0–1). All moves: the share of the
  // opening's games that come through here, by any move order.
  share: number
  reach: number
  games: number
  // Set on an opponent move the engine punishes.
  mistake: { gainCp: number; evalAfterCp: number } | null
  // Our moves only: where it came from, and what players of the level give away on average here
  // (what the student loses without the course).
  origin: MoveOrigin | null
  lossCp: number
  // Our moves only: the position before it is taught in full in a more common line, so this one
  // stops here (the position's key).
  joins: string | null
  // Tactical style, our moves only: how much (in centipawns, from our side) the opponent's
  // real replies give away on average after this move. Null when it was not measured.
  trapCp: number | null
}

export interface DraftOptions {
  budget: number // how many answers the student will learn
  minReach: number // rarer than this the data is noise
  minGames: number // stop when the explorer has fewer games than this in a position
  maxPlies: number // ceiling of a main line (24 = move 12); the position decides when it stops
  system: string[] // the scheme's moves, in order of preference (SAN)
  systemToleranceCp: number // how much the scheme may cost against the engine's best
  systemMinCp: number // ...and the least it may leave us with
  punishFromCp: number // from this advantage on, always the engine's best move
  toleranceCp: number // our move may be this much worse than the engine's best
  mistakeCp: number // an opponent reply this much worse than their best is a mistake
  // solid: among the moves about as good as the engine's best, the one masters play most.
  // tactical: among those, the one after which real opponents of the chosen rating go wrong
  // most (expected centipawns given away), with a small bonus for checks and captures.
  // balanced: the masters' move, unless the best tactical candidate scores at least
  // `minTacticalGainCp` more than it.
  style: 'solid' | 'tactical' | 'balanced'
  minTacticalGainCp: number
}

export const DEFAULT_DRAFT: DraftOptions = {
  budget: 84,
  minReach: 0.002,
  minGames: 100,
  maxPlies: 24,
  system: [],
  systemToleranceCp: 75,
  systemMinCp: 0,
  punishFromCp: 120,
  toleranceCp: 30,
  // A beginner's mistake worth a lesson usually loses about a pawn (often with an attack),
  // not a whole piece.
  mistakeCp: 100,
  style: 'solid',
  minTacticalGainCp: 40,
}

// Why a main line stops where it does.
export type StopReason = 'ready' | 'material' | 'mate' | 'ceiling' | 'no-games'

export interface LineEnd {
  reason: StopReason
  // How many players of the level go wrong in the position after the most common reply.
  nextMoveErrorRate: number | null
  king: KingSafety
}

// Free: could castle at once, with the pieces out.
export type KingSafety = 'castled' | 'free' | 'center'

interface Reply {
  key: string
  fen: string // after it
  san: string
  share: number
  games: number
}

interface Answer {
  san: string
  origin: MoveOrigin
  trapCp: number | null
  order: number
}

interface Position {
  fen: string
  reach: number
  answer: Answer | null
  replies: Reply[] // after our answer
}

// Where the opponent's replies come from: the opening's first moves, or one of our answers.
type Source = Pick<Position, 'reach' | 'replies'> & { order: number }

// Gains above this count as "already winning": a 9-pawn blunder should not outweigh a line
// where many players lose a pawn.
const TRAP_CAP_CP = 500
const CHECK_BONUS_CP = 15
const CAPTURE_BONUS_CP = 5
// The replies that make up this share of the games stand for "what people play".
const COMMON_REPLIES_SHARE = 0.8
const COMMON_REPLY_SHARE = 0.1
// Reach passed on around a repeated position dies out; below this it changes nothing.
const NEGLIGIBLE_REACH = 1e-6
const ENGINE_LINES = 4

// Stop rule of a main line.
const PENDING_GAIN_CP = 60
const MIN_FINAL_CP = -30
const TRAP_ERROR_RATE = 0.25
const CASTLING_TOLERANCE_CP = 30
// A punishment stops once the won material has survived two moves of the opponent.
const SAFE_AFTER_MOVES = 2
const MAX_PUNISHMENT_MOVES = 8

export class RepertoireBuilder {
  private readonly positions = new Map<string, Position>()
  private opening: Source = { reach: 1, replies: [], order: -1 }
  private answered = 0
  private order = 0

  constructor(
    private readonly engine: Engine,
    private readonly explorer: Explorer,
    private readonly student: Color,
    private readonly base: ReadonlyMap<string, string>, // position (FEN without move counters) -> our SAN
    private readonly options: DraftOptions = DEFAULT_DRAFT,
    private readonly onProgress: (answered: number) => void = () => {},
  ) {}

  // Position -> our move, in the order they were chosen.
  get book(): Map<string, string> {
    const answers = [...this.positions].flatMap(([key, { answer }]) => (answer ? [{ key, ...answer }] : []))
    return new Map(answers.sort((a, b) => a.order - b.order).map(({ key, san }) => [key, san]))
  }

  // `start` is the opening's defining moves (e.g. 1.e4 e5 2.Bc4), in English SAN. Returns the
  // repertoire as a tree, where each position is worked out in its most common line.
  async build(start: string[]): Promise<DraftNode[]> {
    if (start.length === 0) throw new Error('informe os lances iniciais da abertura')
    const chess = new Chess()
    const chain: DraftNode[] = []
    for (const san of start) {
      const fenBefore = chess.fen()
      const move = chess.move(san)
      chain.push(node(move.san, move.color, fenBefore, chess.fen(), { reach: 1 }))
    }
    chain.slice(1).forEach((child, i) => chain[i].children.push(child))

    const last = chain[chain.length - 1]
    if (sideToMove(last.fenAfter) === this.student) {
      this.arrive(positionKey(last.fenAfter), last.fenAfter, 1)
      await this.spend()
      last.children = await this.answerNodes(positionKey(last.fenAfter), last)
    } else {
      this.opening.replies = await this.repliesTo(last.fenAfter, 1)
      await this.spend()
      last.children = await this.replyNodes(this.opening, last)
    }
    return [chain[0]]
  }

  // Reach only shrinks along a line, so answering the most common position first gives the most
  // book moves this budget can buy.
  private async spend(): Promise<void> {
    while (this.answered < this.options.budget) {
      const next = [...this.positions].filter(([, p]) => !p.answer).sort(([, a], [, b]) => b.reach - a.reach)
      let answeredOne = false
      for (const [key, position] of next) {
        if (position.reach < this.options.minReach) return
        if (!(await this.answer(key))) continue
        this.onProgress(++this.answered)
        answeredOne = true
        break
      }
      if (!answeredOne) return
    }
  }

  // Gives the position an answer and passes its reach on to what comes next.
  private async answer(key: string): Promise<boolean> {
    const position = this.positions.get(key)!
    if (new Chess(position.fen).isGameOver()) return false
    const choice = await this.chooseOurMove(position.fen)
    if (!choice) return false
    position.answer = { ...choice, order: this.order++ }
    position.replies = await this.repliesTo(play(position.fen, choice.san).fenAfter, position.reach)
    return true
  }

  private async repliesTo(fen: string, reach: number): Promise<Reply[]> {
    if (new Chess(fen).isGameOver()) return []
    const stats = await this.explorer.query(fen, 'amateurs')
    if (!stats || stats.total < this.options.minGames) return []
    return stats.moves
      .filter((m) => m.games > 0)
      .map(({ san, share, games }) => {
        const after = play(fen, san).fenAfter
        const key = positionKey(after)
        this.arrive(key, after, reach * share)
        return { key, fen: after, san, share, games }
      })
  }

  private arrive(key: string, fen: string, reach: number): void {
    if (reach < NEGLIGIBLE_REACH) return
    const known = this.positions.get(key)
    if (!known) {
      this.positions.set(key, { fen, reach, answer: null, replies: [] })
      return
    }
    known.reach += reach
    for (const reply of known.replies) this.arrive(reply.key, reply.fen, reach * reply.share)
  }

  private async chooseOurMove(fen: string): Promise<Omit<Answer, 'order'> | null> {
    const fromBase = this.base.get(positionKey(fen))
    if (fromBase && isLegal(fen, fromBase)) return { san: fromBase, origin: 'base', trapCp: null }

    const lines = (await this.engine.analyse(fen, ENGINE_LINES))?.lines ?? []
    const bestCp = clampedCp(lines[0], this.student)
    if (bestCp === null) return null
    if (bestCp >= this.options.punishFromCp) return { san: lines[0].san[0], origin: 'punishment', trapCp: null }

    const scheme = await this.systemMove(fen, bestCp)
    if (scheme) return { san: scheme, origin: 'system', trapCp: null }

    const good = lines.filter((l) => bestCp - (clampedCp(l, this.student) ?? -Infinity) <= this.options.toleranceCp)
    const masters = await this.explorer.query(fen, 'masters')
    const played = (san: string) => masters?.moves.find((m) => m.san === san)?.games ?? 0
    const byMasters = good.map((l) => l.san[0]).sort((a, b) => played(b) - played(a))
    if (this.options.style === 'solid' || byMasters.length < 2) return { san: byMasters[0], origin: 'engine', trapCp: null }

    // Scored in the masters' order, so a tie keeps the more established move.
    const scored: { san: string; trapCp: number; score: number }[] = []
    for (const san of byMasters) {
      const trapCp = await this.trapCp(fen, san)
      scored.push({ san, trapCp, score: trapCp + forcingBonus(fen, san) })
    }
    const pick = scored.reduce((best, s) => (s.score > best.score ? s : best))
    if (this.options.style === 'balanced' && pick.score - scored[0].score < this.options.minTacticalGainCp) {
      return { san: scored[0].san, origin: 'engine', trapCp: null }
    }
    return { san: pick.san, origin: 'engine', trapCp: pick.trapCp }
  }

  // The first move of the scheme that is playable here without costing too much.
  private async systemMove(fen: string, bestCp: number): Promise<string | null> {
    for (const san of this.options.system) {
      if (!isLegal(fen, san)) continue
      const cp = clampedCp((await this.engine.analyse(play(fen, san).fenAfter, 1))?.lines[0], this.student)
      if (cp !== null && cp >= this.options.systemMinCp && bestCp - cp <= this.options.systemToleranceCp) return play(fen, san).san
    }
    return null
  }

  // What the opponent's real replies give away after our move, weighted by how often each is
  // played: the data side of "tactical" (an engine alone cannot say which traps people fall in).
  private async trapCp(fen: string, san: string): Promise<number> {
    const after = play(fen, san).fenAfter
    const stats = await this.explorer.query(after, 'amateurs')
    if (!stats || stats.total < this.options.minGames) return 0
    const best = clampedCp((await this.engine.analyse(after, 1))?.lines[0], this.student)
    if (best === null) return 0
    let expected = 0
    let covered = 0
    for (const reply of stats.moves) {
      if (covered >= COMMON_REPLIES_SHARE) break
      covered += reply.share
      const cp = clampedCp((await this.engine.analyse(play(after, reply.san).fenAfter, 1))?.lines[0], this.student)
      if (cp !== null) expected += reply.share * Math.min(Math.max(cp - best, 0), TRAP_CAP_CP)
    }
    return Math.round(expected)
  }

  // --- From the book to a tree ---------------------------------------------------------------

  private async answerNodes(key: string, before: DraftNode): Promise<DraftNode[]> {
    const position = this.positions.get(key)
    if (!position?.answer) return []
    const ours = await this.ourNode(before.fenAfter, position)
    ours.children = await this.replyNodes({ ...position, order: position.answer.order }, ours)
    return [ours]
  }

  private async ourNode(fenBefore: string, position: Position): Promise<DraftNode> {
    const { san, origin, trapCp } = position.answer!
    const measure = await measurePosition(position.fen, this.student, this.engine, this.explorer, [san])
    return { ...playNode(fenBefore, san), origin, trapCp, reach: position.reach, lossCp: measure?.meanLossCp ?? 0 }
  }

  private async replyNodes(from: Source, parent: DraftNode): Promise<DraftNode[]> {
    const nodes: DraftNode[] = []
    for (const reply of [...from.replies].sort((a, b) => b.share - a.share)) {
      const target = this.positions.get(reply.key)
      if (!target?.answer) continue
      const theirs = await this.theirNode(parent.fenAfter, reply, target.reach)
      theirs.children =
        this.homeOf(reply.key) === from.order
          ? await this.answerNodes(reply.key, theirs)
          : [{ ...(await this.ourNode(theirs.fenAfter, target)), joins: reply.key }]
      nodes.push(theirs)
    }
    return nodes
  }

  private async theirNode(fenBefore: string, reply: Pick<Reply, 'san' | 'share' | 'games'>, reach: number): Promise<DraftNode> {
    const theirs = { ...playNode(fenBefore, reply.san), share: reply.share, games: reply.games, reach }
    const best = clampedCp((await this.engine.analyse(fenBefore, 1))?.lines[0], this.student)
    const after = clampedCp((await this.engine.analyse(theirs.fenAfter, ENGINE_LINES))?.lines[0], this.student)
    if (best !== null && after !== null && after - best >= this.options.mistakeCp) {
      theirs.mistake = { gainCp: after - best, evalAfterCp: after }
    }
    return theirs
  }

  // The most common way into a position, among the answers chosen before it (so two positions
  // never send the student to each other). Returns the order of that answer.
  private homeOf(key: string): number {
    const { order } = this.positions.get(key)!.answer!
    const sources: Source[] = [this.opening, ...[...this.positions.values()].flatMap((p) => (p.answer ? [{ ...p, order: p.answer.order }] : []))]
    let home = { order: this.opening.order, flow: 0 }
    for (const from of sources) {
      const share = from.order < order ? (from.replies.find((r) => r.key === key)?.share ?? 0) : 0
      if (from.reach * share > home.flow) home = { order: from.order, flow: from.reach * share }
    }
    return home.order
  }

  // --- Where a main line stops ---------------------------------------------------------------

  // Goes on from the end of a line (root to our last move) until the student can play alone,
  // outside the budget. Adds the new moves to the tree and to `line`. With `showCastling`, a line
  // that could stop goes on to the castling, unless the ceiling comes first.
  async finish(line: DraftNode[], showCastling = false): Promise<LineEnd> {
    const mistake = line.find((n) => n.mistake)
    let ready: { end: LineEnd; length: number } | null = null
    for (;;) {
      const last = line[line.length - 1]
      const king = kingSafety(line, this.student)
      const end = (reason: StopReason, nextMoveErrorRate: number | null = null): LineEnd => ({ reason, nextMoveErrorRate, king })
      if (new Chess(last.fenAfter).isCheckmate()) return end('mate')
      if (new Chess(last.fenAfter).isGameOver()) return end('ready')

      const usual = await this.usualReply(last.fenAfter)
      if (!usual) return end('no-games')
      let reply = usual
      const errorRate = await this.errorRateAfter(last.fenAfter, usual.san)

      if (mistake && wonMaterial(line, mistake, this.student)) {
        if (materialIsSafe(line, mistake, this.student) && !(await this.exchangePending(last.fenAfter))) return (await this.castle(line, 'material')) ?? end('material', errorRate)
        if (movesSince(line, mistake, this.student) >= MAX_PUNISHMENT_MOVES) return end('ceiling', errorRate)
      } else {
        if (this.atCeiling(last.fenAfter)) {
          if (!ready) return end('ceiling', errorRate)
          line.length = ready.length
          return ready.end
        }
        const pending = await pendingAnswer(last.fenAfter, this.student, this.engine, this.explorer)
        if (pending) {
          reply = { san: pending.reply, share: pending.share, games: pending.games }
        } else if (king !== 'center' && (errorRate ?? 0) < TRAP_ERROR_RATE && !recaptures(last, usual) && (await this.isQuiet(last.fenAfter))) {
          const castled = await this.castle(line, 'ready')
          if (castled || king === 'castled' || !showCastling) return castled ?? end('ready', errorRate)
          ready ??= { end: end('ready', errorRate), length: line.length }
        }
      }

      if (!(await this.extend(line, reply))) return end('no-games', errorRate)
    }
  }

  // The line could stop here with the king free to castle: show the castling, if it is a good
  // answer to a common reply. One more move the student knows anyway, and the lesson ends with
  // the king safe. Null when the line should stop as it is.
  private async castle(line: DraftNode[], reason: StopReason): Promise<LineEnd | null> {
    const last = line[line.length - 1]
    if (kingSafety(line, this.student) !== 'free' || this.atCeiling(last.fenAfter)) return null
    for (const reply of await this.commonReplies(last.fenAfter)) {
      const { fenAfter: fen } = play(last.fenAfter, reply.san)
      const san = await this.goodCastling(fen)
      if (!san || !(await this.extend(line, reply, san))) continue
      const { fenAfter } = line[line.length - 1]
      const next = await this.usualReply(fenAfter)
      return { reason, nextMoveErrorRate: next && (await this.errorRateAfter(fenAfter, next.san)), king: 'castled' }
    }
    return null
  }

  private async goodCastling(fen: string): Promise<string | null> {
    const key = positionKey(fen)
    const known = this.positions.get(key)?.answer?.san ?? this.base.get(key)
    const castlings = (known ? [known] : ['O-O', 'O-O-O']).filter((san) => san.startsWith('O-O') && isLegal(fen, san))
    if (castlings.length === 0) return null
    const best = clampedCp((await this.engine.analyse(fen, ENGINE_LINES))?.lines[0], this.student)
    for (const san of castlings) {
      const after = play(fen, san).fenAfter
      const cp = clampedCp((await this.engine.analyse(after, 1))?.lines[0], this.student)
      if (best !== null && cp !== null && best - cp <= CASTLING_TOLERANCE_CP && !(await this.exchangePending(after))) return san
    }
    return null
  }

  private atCeiling(fen: string): boolean {
    return plyOf(fen) + 2 > this.options.maxPlies
  }

  // A variation is shorter than a main line: it only must not stop with pieces hanging.
  async settle(line: DraftNode[]): Promise<void> {
    while (!this.atCeiling(line[line.length - 1].fenAfter)) {
      const last = line[line.length - 1]
      if (new Chess(last.fenAfter).isGameOver()) return
      const reply = await this.usualReply(last.fenAfter)
      if (!reply || !(recaptures(last, reply) || (await this.exchangePending(last.fenAfter)))) return
      if (!(await this.extend(line, reply))) return
    }
  }

  // Adds the reply and our answer (the given one, where the course has none yet) to the end of
  // the line. False when we have no answer.
  private async extend(line: DraftNode[], reply: Pick<Reply, 'san' | 'share' | 'games'>, answer?: string): Promise<boolean> {
    const last = line[line.length - 1]
    const theirs = await this.theirNode(last.fenAfter, reply, last.reach * reply.share)
    const key = positionKey(theirs.fenAfter)
    if (!this.positions.has(key)) this.positions.set(key, { fen: theirs.fenAfter, reach: theirs.reach, answer: null, replies: [] })
    const position = this.positions.get(key)!
    if (!position.answer) {
      const choice = answer ? { san: answer, origin: 'engine' as const, trapCp: null } : await this.chooseOurMove(position.fen)
      if (!choice) return false
      position.answer = { ...choice, order: this.order++ }
    }
    const ours = await this.ourNode(theirs.fenAfter, position)
    theirs.children = [ours]
    last.children = [theirs, ...last.children.filter((c) => c.san !== theirs.san)]
    last.joins = null
    line.push(theirs, ours)
    return true
  }

  private async commonReplies(fen: string): Promise<Pick<Reply, 'san' | 'share' | 'games'>[]> {
    const stats = await this.explorer.query(fen, 'amateurs')
    const common = stats && stats.total >= this.options.minGames ? stats.moves.filter((m) => m.share >= COMMON_REPLY_SHARE) : []
    const usual = common.length > 0 ? null : await this.usualReply(fen)
    return usual ? [usual] : common
  }

  // The most played reply; where the games run out, the engine's.
  private async usualReply(fen: string): Promise<Pick<Reply, 'san' | 'share' | 'games'> | null> {
    const stats = await this.explorer.query(fen, 'amateurs')
    if (stats && stats.total >= this.options.minGames && stats.moves[0]) return stats.moves[0]
    const san = (await this.engine.analyse(fen, 1))?.lines[0]?.san[0]
    return san ? { san, share: 1, games: 0 } : null
  }

  private async errorRateAfter(fen: string, reply: string): Promise<number | null> {
    return (await measurePosition(play(fen, reply).fenAfter, this.student, this.engine, this.explorer))?.errorRate ?? null
  }

  private async isQuiet(fen: string): Promise<boolean> {
    const cp = clampedCp((await this.engine.analyse(fen, ENGINE_LINES))?.lines[0], this.student)
    return cp !== null && cp >= MIN_FINAL_CP && !(await this.exchangePending(fen))
  }

  // The opponent has a capture or a check much better than anything calm: the line would stop in
  // the middle of an exchange.
  private async exchangePending(fen: string): Promise<boolean> {
    const lines = (await this.engine.analyse(fen, ENGINE_LINES))?.lines ?? []
    const isForcing = (san: string) => /[x+#]/.test(san)
    if (lines.length < 2 || !isForcing(lines[0].san[0])) return false
    // With only forcing moves on the list, any calm move is worse than the last of them.
    const calm = lines.find((l) => !isForcing(l.san[0])) ?? lines[lines.length - 1]
    return clampedCp(calm, this.student)! - clampedCp(lines[0], this.student)! >= PENDING_GAIN_CP
  }
}

// The usual reply takes back on the square of our capture. The engine may like something else as
// much, but the student will see the exchange.
function recaptures(ours: DraftNode, reply: Pick<Reply, 'san'>): boolean {
  const square = /x([a-h][1-8])/.exec(ours.san)?.[1]
  return square !== undefined && reply.san.includes(`x${square}`)
}

const movesSince = (line: DraftNode[], mistake: DraftNode, student: Color): number =>
  line.slice(line.indexOf(mistake)).filter((n) => n.color === student).length

// After each of our moves since the mistake: are we at least a pawn up on the balance before it?
function materialAhead(line: DraftNode[], mistake: DraftNode, student: Color): boolean[] {
  const before = materialFor(mistake.fenBefore, student)
  return line
    .slice(line.indexOf(mistake))
    .filter((n) => n.color === student)
    .map((n) => materialFor(n.fenAfter, student) - before >= 1)
}

const wonMaterial = (line: DraftNode[], mistake: DraftNode, student: Color): boolean => materialAhead(line, mistake, student).some(Boolean)

function materialIsSafe(line: DraftNode[], mistake: DraftNode, student: Color): boolean {
  const recent = materialAhead(line, mistake, student).slice(-(SAFE_AFTER_MOVES + 1))
  return recent.length > SAFE_AFTER_MOVES && recent.every(Boolean)
}

const HOME_MINORS: Record<Color, string[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] }

// Free to castle means at once, with three of the four minor pieces out.
function kingSafety(line: DraftNode[], student: Color): KingSafety {
  if (line.some((n) => n.color === student && n.san.startsWith('O-O'))) return 'castled'
  const [board, , castling, , ...counters] = line[line.length - 1].fenAfter.split(' ')
  let chess: Chess
  try {
    // Our move again, as if the opponent had passed.
    chess = new Chess([board, student, castling, '-', ...counters].join(' '))
  } catch {
    return 'center' // the opponent is in check: nothing is settled
  }
  const atHome = HOME_MINORS[student].filter((square) => {
    const piece = chess.get(square as Parameters<Chess['get']>[0])
    return piece?.color === student && (piece.type === 'n' || piece.type === 'b')
  })
  return atHome.length <= 1 && chess.moves().some((san) => san.startsWith('O-O')) ? 'free' : 'center'
}

function node(san: string, color: Color, fenBefore: string, fenAfter: string, over: Partial<DraftNode> = {}): DraftNode {
  return {
    san,
    color,
    moveNumber: moveNumberOf(fenBefore),
    fenBefore,
    fenAfter,
    children: [],
    share: 1,
    reach: 0,
    games: 0,
    mistake: null,
    origin: null,
    lossCp: 0,
    joins: null,
    trapCp: null,
    ...over,
  }
}

function play(fen: string, san: string): { san: string; color: Color; fenAfter: string } {
  const chess = new Chess(fen)
  const move = chess.move(san)
  return { san: move.san, color: move.color, fenAfter: chess.fen() }
}

function playNode(fenBefore: string, san: string): DraftNode {
  const move = play(fenBefore, san)
  return node(move.san, move.color, fenBefore, move.fenAfter)
}

function plyOf(fen: string): number {
  return (moveNumberOf(fen) - 1) * 2 + (sideToMove(fen) === 'b' ? 1 : 0)
}

function forcingBonus(fen: string, san: string): number {
  const move = new Chess(fen).move(san)
  return (move.san.includes('+') ? CHECK_BONUS_CP : 0) + (move.captured ? CAPTURE_BONUS_CP : 0)
}

function isLegal(fen: string, san: string): boolean {
  try {
    new Chess(fen).move(san)
    return true
  } catch {
    return false
  }
}

export function labelOf(n: Pick<DraftNode, 'moveNumber' | 'color' | 'san'>): string {
  return moveLabel(n.moveNumber, n.color, n.san)
}
