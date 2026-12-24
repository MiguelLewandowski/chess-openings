import { positionKey } from '@chess-openings/domain'
import { Chess } from 'chess.js'
import { percent } from './coverage'
import { moveLabel, moveNumberOf } from './chess/notation'
import type { Chapter, Color, LineNode } from './chess/types'
import { cardProblem, clampedCp, measurePosition, type Explorer, type PositionMeasure } from './measure'
import { allNodes } from './pgn/read'
import { formatCp, type Engine } from './sources/engine'

export type CardKind = 'CRITICAL' | 'TRAP'

// A short drill attached to a lesson. It starts on the student's move, from a position the
// lesson teaches or one reached by a common mistake it does not cover, and becomes its own
// spaced-repetition item in the app. TRAP when the opponent has just gone wrong.
export interface Card {
  id: string
  kind: CardKind
  title: string
  reason: string // why it was picked, for the reviewer (not shown to students)
  initialFen: string
  studentColor: Color
  roots: LineNode[]
  sourceNodeId: string
  score: number // how much the drill is worth: reach × what players lose there
}

export interface CardOptions {
  maxCritical: number
  maxTraps: number
  minMistakeShare: number
  minTrapGainCp: number
  minTrapEvalCp: number
  solutionPlies: number
}

export const DEFAULT_CARDS: CardOptions = {
  maxCritical: 2,
  maxTraps: 2,
  minMistakeShare: 0.05,
  minTrapGainCp: 150,
  minTrapEvalCp: 150,
  solutionPlies: 3,
}

// What the whole course knows and a single lesson does not.
export interface CardSource {
  engine: Engine
  explorer: Explorer
  players: string // "1200–1399"
  // Share of the opening's games that reach each position the course answers (see coverageOf).
  reach: ReadonlyMap<string, number>
  // The lesson each position shows up in first: the only one that may drill it. A second copy
  // would come back in the reviews as if it were a different card.
  homes: ReadonlyMap<string, number>
}

// Every position on the course's lines, by the first chapter that has it.
export function positionHomes(chapters: Chapter[]): Map<string, number> {
  const homes = new Map<string, number>()
  for (const chapter of chapters) {
    for (const node of allNodes(chapter.roots)) {
      for (const key of [positionKey(node.fenBefore), positionKey(node.fenAfter)]) if (!homes.has(key)) homes.set(key, chapter.index)
    }
  }
  return homes
}

interface Candidate {
  fen: string
  reach: number
  sourceNodeId: string
  opponent: LineNode | { san: string; color: Color; moveNumber: number; fenBefore: string } // the move before it
  solution: string[] // our answer and what follows; empty: the engine's line
}

// A position earns a card when it comes up in real games and people get it wrong (cardProblem).
// Good moves for free: a position most players solve on their own would only fill the reviews.
export async function mineCards(chapter: Chapter, source: CardSource, options = DEFAULT_CARDS): Promise<Card[]> {
  const candidates = [...lessonPositions(chapter, source), ...(await missedMistakes(chapter, source, options))]
  const cards: Card[] = []
  for (const candidate of candidates) {
    if (candidate.reach === 0) continue
    const measure = await measurePosition(candidate.fen, chapter.studentColor, source.engine, source.explorer, candidate.solution.slice(0, 1))
    if (!measure) continue
    const solution = candidate.solution.length > 0 ? candidate.solution : [measure.moves[0].san, ...measure.moves[0].line].slice(0, options.solutionPlies)
    if (cardProblem(measure, solution[0], candidate.reach)) continue
    cards.push(await toCard(chapter, candidate, solution, measure, source, options))
  }
  const best = (kind: CardKind, max: number) => cards.filter((c) => c.kind === kind).sort((a, b) => b.score - a.score).slice(0, max)
  return [...best('CRITICAL', options.maxCritical), ...best('TRAP', options.maxTraps)].map((card, i) => {
    const id = `c${chapter.index + 1}-card${i + 1}`
    return { ...card, id, roots: chainFromSans(card.initialFen, sansOf(card.roots), id) }
  })
}

// The student's turns in the lesson, variations included: the app only replays the main line,
// so for the others a card is the only practice there is.
function lessonPositions(chapter: Chapter, { reach, homes }: CardSource): Candidate[] {
  const seen = new Set<string>()
  return allNodes(chapter.roots).flatMap((opponent) => {
    const ours = opponent.children[0]
    const key = positionKey(opponent.fenAfter)
    if (opponent.color === chapter.studentColor || !ours || homes.get(key) !== chapter.index || seen.has(key)) return []
    seen.add(key)
    const solution = [ours, ...(ours.children[0] ? [ours.children[0], ...ours.children[0].children.slice(0, 1)] : [])]
    return [{ fen: ours.fenBefore, reach: reach.get(key) ?? 0, sourceNodeId: ours.id, opponent, solution: solution.map((n) => n.san) }]
  })
}

// Popular replies the course has no line for and that the engine punishes.
async function missedMistakes(chapter: Chapter, { engine, explorer, reach, homes }: CardSource, options: CardOptions): Promise<Candidate[]> {
  const found: Candidate[] = []
  const seen = new Set<string>()
  for (const ours of allNodes(chapter.roots)) {
    const key = positionKey(ours.fenAfter)
    if (ours.color !== chapter.studentColor || homes.get(key) !== chapter.index || seen.has(key)) continue
    seen.add(key)
    const here = reach.get(positionKey(ours.fenBefore)) ?? 0
    if (here === 0) continue
    for (const reply of (await explorer.query(ours.fenAfter, 'amateurs'))?.moves ?? []) {
      if (reply.share < options.minMistakeShare) continue
      const chess = new Chess(ours.fenAfter)
      const { san, color } = chess.move(reply.san)
      const opponent = { san, color, moveNumber: moveNumberOf(ours.fenAfter), fenBefore: ours.fenAfter }
      if (homes.has(positionKey(chess.fen())) || chess.isGameOver()) continue
      if (!(await isMistake(opponent.fenBefore, chess.fen(), chapter.studentColor, engine, options))) continue
      found.push({ fen: chess.fen(), reach: here * reply.share, sourceNodeId: ours.id, opponent, solution: [] })
    }
  }
  return found
}

async function isMistake(before: string, after: string, student: Color, engine: Engine, options: CardOptions): Promise<boolean> {
  const cp = async (fen: string) => clampedCp((await engine.analyse(fen, 1))?.lines[0], student)
  const [was, is] = [await cp(before), await cp(after)]
  return was !== null && is !== null && is >= options.minTrapEvalCp && is - was >= options.minTrapGainCp
}

async function toCard(chapter: Chapter, candidate: Candidate, solution: string[], measure: PositionMeasure, source: CardSource, options: CardOptions): Promise<Card> {
  const { opponent, reach, fen } = candidate
  const label = moveLabel(opponent.moveNumber, opponent.color, opponent.san)
  const trap = await isMistake(opponent.fenBefore, fen, chapter.studentColor, source.engine, options)
  return {
    id: '',
    kind: trap ? 'TRAP' : 'CRITICAL',
    title: trap ? `Armadilha: ${label}?` : `Crítica: após ${label}`,
    reason:
      `Aparece em ${percent(reach)} das partidas, e ${percent(measure.errorRate ?? 0)} dos jogadores de ${source.players} erram o lance` +
      (trap ? `; a posição vale ${formatCp(measure.moves[0].cp)} para o aluno.` : '.'),
    initialFen: fen,
    studentColor: chapter.studentColor,
    roots: chainFromSans(fen, solution, 'card'),
    sourceNodeId: candidate.sourceNodeId,
    score: reach * (measure.meanLossCp ?? 0),
  }
}

const sansOf = (roots: LineNode[]): string[] => (roots[0] ? [roots[0].san, ...sansOf(roots[0].children)] : [])

// Builds a single-line tree (no variations) from SAN moves.
export function chainFromSans(fen: string, sans: string[], idPrefix: string): LineNode[] {
  const chess = new Chess(fen)
  const nodes: LineNode[] = []
  for (const san of sans) {
    const fenBefore = chess.fen()
    let move
    try {
      move = chess.move(san)
    } catch {
      break // an illegal move ends the line; nothing after it can be trusted
    }
    nodes.push({
      id: `${idPrefix}-${nodes.length + 1}`,
      ply: nodes.length + 1,
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ''}`,
      color: move.color,
      moveNumber: moveNumberOf(fenBefore),
      fenBefore,
      fenAfter: chess.fen(),
      mainline: true,
      authorComment: '',
      authorArrows: [],
      authorHighlights: [],
      children: [],
    })
  }
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].children = [nodes[i + 1]]
  return nodes.length > 0 ? [nodes[0]] : []
}
