import { positionKey } from './GameStart'
import { STARTING_FEN } from './LessonBranch'
import { BAND_DEPTH, RATING_BANDS, isRatingBand, type RatingBand } from './RatingBand'
import { offeredMoves, parseMoveFacts, type MoveFact } from './RepertoireAnswer'
import { COUNTED_MIN_GAMES, ESSENTIAL_MIN_REACH, LISTED_MIN_REACH, type CountedMove, type PositionFrequency } from './RepertoireGap'

// What the counting tool reads offline (tools/lesson-author, `pnpm repertoire:count`) and the import
// stores: how often each move is played and what it costs. No click of a student asks for it.

export interface PositionAnswer {
  key: string
  san: string
  // Pawns it gives away against the best move.
  loss: number
  // The best answer of the other side, SAN; null when the engine gave none.
  reply: string | null
  facts: readonly MoveFact[]
}

export interface PositionTable {
  // ISO date: what people play changes slowly, and the page says when it was read.
  readAt: string
  positions: readonly (PositionFrequency & { band: RatingBand })[]
  answers: readonly PositionAnswer[]
}

// The column is free JSON: null when it does not read.
export function parseCountedMoves(value: unknown): CountedMove[] | null {
  const isMove = (m: unknown): m is CountedMove => {
    if (!isRecord(m)) return false
    return isText(m.san) && isText(m.next) && isCount(m.games)
  }
  return Array.isArray(value) && value.every(isMove) ? value : null
}

// Throws saying which entry is wrong: half a table would show wrong odds without a word.
export function parsePositionTable(value: unknown): PositionTable {
  if (!isRecord(value) || !Array.isArray(value.positions) || !Array.isArray(value.answers)) throw new Error('o arquivo não é uma tabela de posições')
  if (typeof value.readAt !== 'string' || Number.isNaN(Date.parse(value.readAt))) throw new Error('falta a data da leitura (readAt)')
  const table = { readAt: value.readAt, positions: value.positions.map(readPosition), answers: value.answers.map(readAnswer) }
  refuseRepeated('posição', table.positions.map((p) => `${p.band} ${p.key}`))
  refuseRepeated('resposta', table.answers.map((a) => `${a.key} ${a.san}`))
  return table
}

// A move of the student's this common may be the one they choose.
export const LIKELY_CHOICE = 0.1

// Throws listing the positions where a student without any course is asked for a move and the table
// has none evaluated, or no average loss: the ones they get to by the common moves and by the ones
// the page itself offers. It walks the table instead of trusting whoever made it: whose turn it is
// comes from the position, and each side is looked at on its own, because after 1.e4 White waits
// and Black is asked. A band that is not in the file is not looked at.
export function refuseUnanswered(table: PositionTable): void {
  const missing = unansweredPositions(table)
  if (missing.length > 0) throw new Error(`${missing.length} posições em que é a vez do aluno sem lance avaliado ou sem perda média:\n${missing.join('\n')}`)
}

export function unansweredPositions({ positions, answers }: PositionTable): string[] {
  const losses = new Map<string, Map<string, number>>()
  for (const { key, san, loss } of answers) losses.set(key, (losses.get(key) ?? new Map<string, number>()).set(san, loss))
  return RATING_BANDS.filter((band) => positions.some((p) => p.band === band)).flatMap((band) => {
    const counted = new Map(positions.filter((p) => p.band === band).map((p) => [p.key, p]))
    return (['w', 'b'] as const).flatMap((student) => {
      const missing: string[] = []
      let stops = new Map([[positionKey(STARTING_FEN), { reach: 1, line: [] as string[] }]])
      for (let ply = 0; ply < 2 * BAND_DEPTH[band]; ply++) {
        const after: typeof stops = new Map()
        for (const [key, { reach, line }] of stops) {
          const position = counted.get(key)
          const asked = key.split(' ')[1] === student
          const known = losses.get(key)
          // Counted and hardly ever played is an answer too: nobody is asked there.
          if (position ? position.games < COUNTED_MIN_GAMES : !asked) continue
          if (asked && (!known || !position || position.cost === null)) missing.push(`${band}, ${student === 'w' ? 'brancas' : 'pretas'}, ${line.join(' ') || 'primeiro lance'} (${key})`)
          if (!position) continue
          const offered = asked && known ? offeredMoves(position, known) : []
          for (const { san, games, next } of position.moves) {
            const share = games / position.games
            const reached = asked ? reach : reach * share
            // The answers to every first move worth listing; further on, only what is essential.
            if (asked ? share < LIKELY_CHOICE && !offered.includes(san) : reached < (line.length === 0 ? LISTED_MIN_REACH : ESSENTIAL_MIN_REACH)) continue
            if (reached > (after.get(next)?.reach ?? 0)) after.set(next, { reach: reached, line: [...line, san] })
          }
        }
        stops = after
      }
      return missing
    })
  })
}

// The database takes one row for each and would refuse the file halfway, after the check said yes.
function refuseRepeated(what: string, ids: readonly string[]): void {
  const seen = new Set<string>()
  ids.forEach((id, i) => {
    if (seen.has(id)) throw new Error(`${what} ${i + 1} repetida: ${id}`)
    seen.add(id)
  })
}

function readPosition(value: unknown, i: number): PositionTable['positions'][number] {
  const p = isRecord(value) ? value : {}
  const moves = parseCountedMoves(p.moves)
  if (!isText(p.key) || typeof p.band !== 'string' || !isRatingBand(p.band) || !isCount(p.games) || !(p.cost === null || isPawns(p.cost)) || !moves) {
    throw new Error(`posição ${i + 1} inválida`)
  }
  if (moves.reduce((sum, m) => sum + m.games, 0) > p.games) throw new Error(`posição ${i + 1}: os lances somam mais partidas que a posição`)
  return { key: p.key, band: p.band, games: p.games, cost: p.cost, moves }
}

function readAnswer(value: unknown, i: number): PositionAnswer {
  const a = isRecord(value) ? value : {}
  const facts = parseMoveFacts(a.facts)
  if (!isText(a.key) || !isText(a.san) || !isPawns(a.loss) || !(a.reply === null || isText(a.reply)) || !facts) throw new Error(`resposta ${i + 1} inválida`)
  return { key: a.key, san: a.san, loss: a.loss, reply: a.reply, facts }
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0
const isPawns = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isCount = (value: unknown): value is number => isPawns(value) && Number.isInteger(value)
