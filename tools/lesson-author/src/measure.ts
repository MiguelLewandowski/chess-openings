import { alternativesTo, type MoveAlternatives } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import type { Color } from './chess/types'
import { percent } from './coverage'
import { studentCp, type Engine, type EngineLine } from './sources/engine'
import type { ExplorerResult } from './sources/explorer'

// What a position asks of the student, in numbers: what each move people play is worth and how
// many of them go wrong. The cards, the audit and the draft all decide from here.

export interface Explorer {
  query(fen: string, db: 'masters' | 'amateurs'): Promise<ExplorerResult | null>
}

export interface MeasuredReply {
  san: string
  cp: number // for the student
  share: number // of the games of the student's level
  line: string[] // the continuation after it
}

export interface PositionMeasure {
  moves: MeasuredReply[] // best first
  // Share of the players whose move loses MISTAKE_CP or more to the best one. Null without
  // enough games.
  errorRate: number | null
  // What those players give away here on average, in centipawns.
  meanLossCp: number | null
}

const ENGINE_LINES = 4
const POPULAR_SHARE = 0.03
const MAX_POPULAR = 8
const MIN_GAMES = 30
export const MISTAKE_CP = 80
// Beyond this a position is won either way: +15 against +11 is not a mistake.
const WON_CP = 1000
// A lost queen should not outweigh a position where many players lose a pawn.
const MAX_LOSS_CP = 500

export const clampedCp = (line: EngineLine | undefined, student: Color): number | null => {
  const cp = studentCp(line, student)
  return cp === null ? null : Math.max(-WON_CP, Math.min(WON_CP, cp))
}

// `asked`: moves to measure even when nobody plays them (the course's own answer).
export async function measurePosition(fen: string, student: Color, engine: Engine, explorer: Explorer, asked: string[] = []): Promise<PositionMeasure | null> {
  const analysis = await engine.analyse(fen, ENGINE_LINES)
  if (!analysis) return null
  const stats = await explorer.query(fen, 'amateurs')
  const shareOf = (san: string) => stats?.moves.find((m) => m.san === san)?.share ?? 0

  const moves = new Map<string, MeasuredReply>()
  for (const line of analysis.lines) {
    const cp = clampedCp(line, student)
    if (cp !== null) moves.set(line.san[0], { san: line.san[0], cp, share: shareOf(line.san[0]), line: line.san.slice(1) })
  }
  const popular = (stats?.moves ?? []).filter((m) => m.share >= POPULAR_SHARE).slice(0, MAX_POPULAR)
  for (const san of [...popular.map((m) => m.san), ...asked]) {
    if (!moves.has(san)) {
      const reply = await measureReply(fen, san, student, engine)
      if (reply) moves.set(san, { ...reply, share: shareOf(san) })
    }
  }

  const sorted = [...moves.values()].sort((a, b) => b.cp - a.cp)
  const played = sorted.filter((m) => popular.some((p) => p.san === m.san))
  const total = played.reduce((sum, m) => sum + m.share, 0)
  const wrong = played.filter((m) => sorted[0].cp - m.cp >= MISTAKE_CP).reduce((sum, m) => sum + m.share, 0)
  const given = played.reduce((sum, m) => sum + m.share * Math.min(sorted[0].cp - m.cp, MAX_LOSS_CP), 0)
  const enough = stats !== null && stats.total >= MIN_GAMES && total > 0
  return { moves: sorted, errorRate: enough ? wrong / total : null, meanLossCp: enough ? given / total : null }
}

async function measureReply(fen: string, san: string, student: Color, engine: Engine): Promise<Omit<MeasuredReply, 'share'> | null> {
  const chess = new Chess(fen)
  chess.move(san)
  if (chess.isCheckmate()) return { san, cp: WON_CP, line: [] }
  if (chess.isGameOver()) return { san, cp: 0, line: [] }
  const line = (await engine.analyse(chess.fen(), 1))?.lines[0]
  const cp = clampedCp(line, student)
  return line && cp !== null ? { san, cp, line: line.san } : null
}

export const lossOf = (measure: PositionMeasure, san: string): number | null => {
  const move = measure.moves.find((m) => m.san === san)
  return move ? measure.moves[0].cp - move.cp : null
}

// How much worse the best move other than `san` is. A big gap means the position has one answer.
export function gapAfter(measure: PositionMeasure, san: string): number | null {
  const move = measure.moves.find((m) => m.san === san)
  const second = measure.moves.find((m) => m.san !== san)
  return move && second ? move.cp - second.cp : null
}

export function alternativesOf(measure: PositionMeasure, san: string): MoveAlternatives | null {
  const toDomain = (m: MeasuredReply) => ({ san: m.san, share: m.share, evaluation: m.cp / 100, line: m.line })
  const own = measure.moves.find((m) => m.san === san)
  return own ? alternativesTo(toDomain(own), measure.moves.filter((m) => m !== own).map(toDomain)) : null
}

// --- What deserves a card ------------------------------------------------------------------

export const CARD_RULE = { minReach: 0.005, minErrorRate: 0.25, onlyAnswerGapCp: 30, onlyAnswerErrorRate: 0.1 }

// A card costs the student a place in the reviews, so it is only worth it in a position that
// comes up and that people get wrong. Null when it is worth it, else the reason it is not.
export function cardProblem(measure: PositionMeasure, san: string, reach: number): string | null {
  if (reach < CARD_RULE.minReach) return `aparece em ${percent(reach)} das partidas (mínimo ${percent(CARD_RULE.minReach)})`
  if (measure.errorRate === null) return 'não há partidas bastantes do nível para saber se é difícil'
  if (measure.errorRate >= CARD_RULE.minErrorRate) return null
  const gap = gapAfter(measure, san) ?? 0
  if (gap > CARD_RULE.onlyAnswerGapCp && measure.errorRate >= CARD_RULE.onlyAnswerErrorRate) return null
  return `só ${percent(measure.errorRate)} dos jogadores do nível erram`
}

// --- Where a line may stop -----------------------------------------------------------------

const COMMON_REPLY_SHARE = 0.12
const ONLY_MOVE_GAP_CP = 150

export interface PendingAnswer {
  reply: string
  share: number
  games: number
  answer: string
  gapCp: number
}

// A common reply after `fen` (opponent to move) that leaves the student a single good move:
// stopping here would hide the move that most needs teaching.
export async function pendingAnswer(fen: string, student: Color, engine: Engine, explorer: Explorer): Promise<PendingAnswer | null> {
  const stats = await explorer.query(fen, 'amateurs')
  if (!stats || stats.total < MIN_GAMES) return null
  for (const reply of stats.moves.filter((m) => m.share >= COMMON_REPLY_SHARE)) {
    const chess = new Chess(fen)
    chess.move(reply.san)
    if (chess.isGameOver() || chess.moves().length < 2) continue
    const lines = (await engine.analyse(chess.fen(), ENGINE_LINES))?.lines ?? []
    const [best, second] = [clampedCp(lines[0], student), clampedCp(lines[1], student)]
    if (best !== null && second !== null && best - second >= ONLY_MOVE_GAP_CP) {
      return { reply: reply.san, share: reply.share, games: reply.games, answer: lines[0].san[0], gapCp: best - second }
    }
  }
  return null
}
