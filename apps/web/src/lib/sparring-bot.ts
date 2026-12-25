// The opponent of the free game. Stockfish's own weakening (Skill Level, UCI_Elo) does not go
// below about 1320 and plays "perfect moves with a lot of noise mixed in". A beginner needs a
// gentler, steadier opponent, so the engine only lists its best candidates (MultiPV) at a
// shallow depth and the level picks among them: the higher the temperature, the more often a
// worse candidate; now and then (`slipRate`) a move with no thought at all, which is how a
// beginner hangs a piece. Pure and seeded from outside, so it is testable.

import { LIGHT_BENTO } from '@chess-openings/domain'

// The opponents the student picks from; a game may also be against the light Bento of the ladder.
export type BotLevelKey = 'l400' | 'l600' | 'l800' | 'l1000' | 'l1200' | 'l1400' | 'l1600'
export type GameLevelKey = BotLevelKey | typeof LIGHT_BENTO

export interface BotLevel {
  key: GameLevelKey
  // A first name, the same in every language; in alphabetical order from the weakest, so the
  // ladder reads B, C, D… The description of each one is in the messages.
  name: string
  // The rating the level aims at, shown as "about N" (see the measurement above BOT_LEVELS).
  rating: number
  // How far the engine looks (plies) before listing its candidates.
  depth: number
  // How many candidates it lists.
  multiPv: number
  // Centipawns: a candidate this much worse than the best is e^-1 as likely to be picked.
  temperatureCp: number
  // Chance of a move picked from all legal moves at random. Never in the opening.
  slipRate: number
  // Set for the levels the Maia network plays to the end of the game: how freely it draws among
  // the moves people play (see moveChances). The others only have it in the opening.
  networkTemperature?: number
  // No network in the opening of a free game: its book moves are what beat a beginner there. A
  // game from the end of a lesson keeps it, or the line just studied would never come up.
  opensAlone?: boolean
}

// Measured with scripts/calibrate-sparring.ts (16/12/2026, 510 games, the same lite engine):
// 438, 606, 740, 930, 1178, 1421 and 1685, about ±40 each, on the scale of Stockfish's own
// UCI_Elo (anchors 1320, 1500 and 1700). That scale comes from engine rating lists, not from
// Lichess or Chess.com players: read "about 400" as a step on a ladder, not a promise.
// With the network in the opening (24/12/2026, 60 games each, about ±90) the steps between
// neighbours are 114, 134, 215, 338, 114 and 47. Against themselves without it, Bento gained some
// 180 points and Clara 70 (their random moves used to begin on move one), Heitor lost 160.
export const BOT_LEVELS: readonly (BotLevel & { key: BotLevelKey })[] = [
  { key: 'l400', name: 'Bento', rating: 400, depth: 1, multiPv: 10, temperatureCp: 300, slipRate: 0.3, opensAlone: true },
  { key: 'l600', name: 'Clara', rating: 600, depth: 1, multiPv: 8, temperatureCp: 250, slipRate: 0.27 },
  { key: 'l800', name: 'Davi', rating: 800, depth: 2, multiPv: 8, temperatureCp: 230, slipRate: 0.26 },
  { key: 'l1000', name: 'Elisa', rating: 1000, depth: 2, multiPv: 6, temperatureCp: 170, slipRate: 0.2 },
  { key: 'l1200', name: 'Fábio', rating: 1200, depth: 3, multiPv: 6, temperatureCp: 130, slipRate: 0.13 },
  { key: 'l1400', name: 'Gabi', rating: 1400, depth: 3, multiPv: 5, temperatureCp: 90, slipRate: 0.08, networkTemperature: 0.7 },
  { key: 'l1600', name: 'Heitor', rating: 1500, depth: 4, multiPv: 5, temperatureCp: 70, slipRate: 0.04, networkTemperature: 0.5 },
]

// Bento on the first rungs of the ladder (see GameLadder in the domain): half of his moves are no
// thought at all.
const LIGHT: BotLevel = { ...BOT_LEVELS[0], key: LIGHT_BENTO, slipRate: 0.5 }

export const DEFAULT_BOT_LEVEL: BotLevelKey = 'l600'

export function botLevel(key: string | undefined): BotLevel {
  if (key === LIGHT_BENTO) return LIGHT
  return BOT_LEVELS.find((l) => l.key === key) ?? BOT_LEVELS.find((l) => l.key === DEFAULT_BOT_LEVEL)!
}

// Bento is Bento to the student, light or not.
export function opponentKey(level: GameLevelKey): BotLevelKey {
  return level === LIGHT_BENTO ? 'l400' : level
}

export function isBotLevelKey(value: string | null | undefined): value is BotLevelKey {
  return BOT_LEVELS.some((l) => l.key === value)
}

export function isGameLevelKey(value: string | null | undefined): value is GameLevelKey {
  return value === LIGHT_BENTO || isBotLevelKey(value)
}

// The first ten moves of a game with the pieces still on the board; an endgame position from a
// lesson also counts its moves from 1.
const OPENING_MOVES = 10
const OPENING_PIECES = 20

export function isOpeningPhase(fen: string): boolean {
  const [board, , , , , moveNumber] = fen.split(' ')
  return Number(moveNumber) <= OPENING_MOVES && board.replace(/[^a-z]/gi, '').length >= OPENING_PIECES
}

// In the opening every level answers as people do, so that a student gets to use the lines they
// studied; what sets the levels apart is the play after it. Null when the network has no say.
export function networkTemperature(fen: string, level: Pick<BotLevel, 'networkTemperature' | 'opensAlone'>, fromLesson: boolean): number | null {
  if (!needsNetwork(level, fromLesson)) return null
  return isOpeningPhase(fen) ? 1 : (level.networkTemperature ?? null)
}

// Whether the network plays any move of the game: some 6 MB not to download when it does not.
export function needsNetwork(level: Pick<BotLevel, 'opensAlone'>, fromLesson: boolean): boolean {
  return fromLesson || !level.opensAlone
}

export function slipRateAt(fen: string, level: Pick<BotLevel, 'slipRate'>): number {
  return isOpeningPhase(fen) ? 0 : level.slipRate
}

// A candidate move and its score for the side to move: centipawns, or a mate turned into a big
// number (sooner mates higher, being mated later better than sooner).
export interface Candidate {
  move: string
  score: number
}

const MATE_SCORE = 100_000

export function scoreFromUci(kind: 'cp' | 'mate', value: number): number {
  if (kind === 'cp') return value
  return value > 0 ? MATE_SCORE - value : -MATE_SCORE - value
}

// "info depth 5 seldepth 7 multipv 2 score cp -14 ... pv d2d4 g8f6" → the 2nd candidate. Null
// for lines without a principal variation or with a bound instead of a score.
export function parseCandidateLine(line: string): { depth: number; index: number; candidate: Candidate } | null {
  const match = /^info .*?\bdepth (\d+)\b.*?\bmultipv (\d+)\b.*?\bscore (cp|mate) (-?\d+)( lowerbound| upperbound)?.*?\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(line)
  if (!match || match[5]) return null
  return {
    depth: Number(match[1]),
    index: Number(match[2]),
    candidate: { move: match[6], score: scoreFromUci(match[3] as 'cp' | 'mate', Number(match[4])) },
  }
}

// The candidates of the deepest depth the engine reported for every line, best first.
export function collectCandidates(lines: string[]): Candidate[] {
  const byIndex = new Map<number, { depth: number; candidate: Candidate }>()
  for (const line of lines) {
    const parsed = parseCandidateLine(line)
    if (!parsed) continue
    const known = byIndex.get(parsed.index)
    if (!known || parsed.depth >= known.depth) byIndex.set(parsed.index, parsed)
  }
  const deepest = Math.max(0, ...[...byIndex.values()].map((e) => e.depth))
  return [...byIndex.values()]
    .filter((e) => e.depth === deepest || byIndex.size === 1)
    .map((e) => e.candidate)
    .sort((a, b) => b.score - a.score)
}

// The bot's move. `random` returns numbers in [0, 1), like Math.random; tests pass a seeded one.
export function chooseBotMove({
  candidates,
  legalMoves,
  level,
  random,
}: {
  candidates: Candidate[]
  legalMoves: string[]
  level: Pick<BotLevel, 'temperatureCp' | 'slipRate'>
  random: () => number
}): string | null {
  if (legalMoves.length === 0) return null
  if (candidates.length === 0 || random() < level.slipRate) return legalMoves[Math.floor(random() * legalMoves.length)]

  const best = candidates[0].score
  if (level.temperatureCp <= 0) return candidates[0].move
  const weights = candidates.map((c) => Math.exp(-(best - c.score) / level.temperatureCp))
  let roll = random() * weights.reduce((sum, w) => sum + w, 0)
  for (let i = 0; i < candidates.length; i++) {
    roll -= weights[i]
    if (roll < 0) return candidates[i].move
  }
  return candidates[candidates.length - 1].move
}

// A small seeded generator (mulberry32), for tests and for the calibration script.
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
