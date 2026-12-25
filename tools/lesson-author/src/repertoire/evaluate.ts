import { COST_CAP, positionKey, type CountedMove, type PositionAnswer } from '@chess-openings/domain'
import { sideToMove } from '../chess/notation'
import { studentCp, type Engine, type EngineLine } from '../sources/engine'
import { moveFacts } from './move-facts'
import { fenAfter } from './walk'

const BEST_MOVES = 5
// A move nobody plays is not worth an engine run of its own.
const EVALUATED_MIN_SHARE = 0.01
// With less than this of the games evaluated, the average says nothing.
const COST_MIN_COVERAGE = 0.8
// A mate is worth "a lot", not ten thousand.
const LOSS_CAP = 10

// How much each move played in the position gives away. `best` looks at the position itself (the
// cloud, when it can); `engine` at what comes after a move that is not among the best.
export async function evaluatePosition(fen: string, played: readonly string[], { best, engine }: { best: Engine; engine: Engine }): Promise<PositionAnswer[]> {
  const student = sideToMove(fen)
  const result = await best.analyse(fen, BEST_MOVES)
  const top = studentCp(result?.lines[0], student)
  if (!result || top === null) return []

  const answers: PositionAnswer[] = []
  const add = (san: string, line: EngineLine | undefined, reply: string | undefined) => {
    if (answers.some((a) => a.san === san)) return
    const value = studentCp(line, student)
    if (value === null) return
    const loss = Math.min(LOSS_CAP, Math.max(0, Math.round(top - value) / 100))
    answers.push({ key: positionKey(fen), san, loss, reply: reply ?? null, facts: moveFacts(fen, san) })
  }
  // The cloud repeats a move now and then; the first line of it is the best one.
  for (const line of result.lines) add(line.san[0], line, line.san[1])
  for (const san of played) {
    if (answers.some((a) => a.san === san)) continue
    const line = (await engine.analyse(fenAfter(fen, san), 1))?.lines[0]
    add(san, line, line?.san[0])
  }
  return answers
}

export const worthEvaluating = ({ games, moves }: { games: number; moves: readonly CountedMove[] }): string[] =>
  moves.filter((m) => m.games / games >= EVALUATED_MIN_SHARE).map((m) => m.san)

export function averageCost({ games, moves }: { games: number; moves: readonly CountedMove[] }, losses: ReadonlyMap<string, number>): number | null {
  const evaluated = moves.filter((m) => losses.has(m.san))
  const covered = evaluated.reduce((sum, m) => sum + m.games, 0)
  if (covered === 0 || covered / games < COST_MIN_COVERAGE) return null
  const given = evaluated.reduce((sum, m) => sum + m.games * Math.min(losses.get(m.san) ?? 0, COST_CAP), 0)
  return Math.round((given / covered) * 1000) / 1000
}
