// The other moves a student may play where the course has its own: the ones that are as good
// (`also`: not a mistake, the course only asks for its move) and the popular mistakes, with the line
// that punishes them: `miss` gives a pawn or more away, `slip` less than that. Kept on the course's
// move, in Move.alternatives. Null there is a position nobody measured; one with nothing to tell is
// kept with empty lists.

export interface AlsoGoodMove {
  san: string
  // How often players of the course's level play it in this position, 0–1. 0 also where nobody
  // counted: an endgame or a position set up for the lesson.
  share: number
}

export interface PopularMistake {
  san: string
  share: number
  // Pawns given away against the course's move. 0 when the result is the same and the move is only
  // slower (a solved endgame).
  loss: number
  // What happens next, SAN, starting with the opponent's reply. Empty when the move ends the game:
  // stalemate.
  line: string[]
  // What goes wrong, in one sentence of the course's language, when somebody wrote it.
  why?: string
}

export interface MoveAlternatives {
  also: AlsoGoodMove[]
  miss: PopularMistake[]
  // Absent when there is none.
  slip?: PopularMistake[]
}

export const ALSO_GOOD_MAX_LOSS = 0.3
export const MISS_MIN_LOSS = 1
export const MISS_MIN_SHARE = 0.05
export const WHY_MAX_LENGTH = 140
export const MISS_LINE_MIN_PLIES = 2
export const MISS_LINE_MAX_PLIES = 6

// A move measured in the position, evaluated in pawns from the student's side.
export interface MeasuredMove {
  san: string
  share: number
  evaluation: number
  // The continuation after it, SAN, starting with the opponent's reply.
  line: string[]
}

export function alternativesTo(book: MeasuredMove, others: readonly MeasuredMove[]): MoveAlternatives {
  const rated = others
    .filter((m) => m.san !== book.san)
    // Rounded first: 0.42 - 0.12 must be 0.30, not a hair above it.
    .map((m) => ({ ...m, loss: round(book.evaluation - m.evaluation, 2), share: round(m.share, 3) }))
    .sort((a, b) => b.share - a.share)
  const also = rated.filter((m) => m.loss <= ALSO_GOOD_MAX_LOSS).map(({ san, share }) => ({ san, share }))
  const mistakes = rated
    .filter((m) => m.share >= MISS_MIN_SHARE && m.loss > ALSO_GOOD_MAX_LOSS)
    .map(({ san, share, loss, line }) => ({ san, share, loss, line: punishingLine(line) }))
    .filter((m) => m.line.length > 0)
  return listed(
    also,
    mistakes.filter((m) => m.loss >= MISS_MIN_LOSS),
    mistakes.filter((m) => m.loss < MISS_MIN_LOSS),
  )
}

const listed = (also: AlsoGoodMove[], miss: PopularMistake[], slip: PopularMistake[]): MoveAlternatives => ({
  also,
  miss,
  ...(slip.length > 0 ? { slip } : {}),
})

export const popularMistakes = ({ miss, slip = [] }: MoveAlternatives): PopularMistake[] => [...miss, ...slip]

export const ONE_ANSWER_MAX_ALSO = 0.25
export const ONE_ANSWER_MAX_KNOWN = 0.8
// A move that loses less than this is still an answer a student may defend.
export const ONE_ANSWER_SOFT_LOSS = 0.5

// How many players choose another move that is as good, or nearly.
export function otherGoodMoves({ also, slip = [] }: MoveAlternatives): number {
  const nearly = slip.filter((m) => m.loss < ONE_ANSWER_SOFT_LOSS)
  return round([...also, ...nearly].reduce((sum, m) => sum + m.share, 0), 3)
}

// Whether the position is worth a question: few players choose another good move (the
// student would be guessing which one the course wants) and not everybody finds the course's
// already. `share` is how often the course's move is played. Nobody measured: no question.
export function hasOneAnswer(share: number | null | undefined, alternatives: MoveAlternatives | null | undefined): boolean {
  if (typeof share !== 'number' || !alternatives) return false
  return otherGoodMoves(alternatives) <= ONE_ANSWER_MAX_ALSO && share < ONE_ANSWER_MAX_KNOWN
}

// The engine's line goes on with quiet moves after the damage is done: stop at the last capture
// or check, unless that would leave less than a reply and an answer.
function punishingLine(line: readonly string[]): string[] {
  const kept = line.slice(0, MISS_LINE_MAX_PLIES)
  const lastForcing = kept.map((san) => /[x+#]/.test(san)).lastIndexOf(true)
  if (lastForcing < 0) return kept
  return kept.slice(0, Math.max(MISS_LINE_MIN_PLIES, lastForcing + 1))
}

function round(value: number, digits: number): number {
  return Number(value.toFixed(digits))
}

// What the database (a free JSON column) or the network handed over; anything else is null.
export function parseMoveAlternatives(value: unknown): MoveAlternatives | null {
  if (typeof value !== 'object' || value === null) return null
  const { also, miss, slip = [] } = value as { also?: unknown; miss?: unknown; slip?: unknown }
  if (!Array.isArray(also) || !Array.isArray(miss) || !Array.isArray(slip)) return null
  return also.every(isAlsoGood) && miss.every(isPopularMistake) && slip.every(isPopularMistake) ? listed(also, miss, slip) : null
}

function isAlsoGood(value: unknown): value is AlsoGoodMove {
  if (typeof value !== 'object' || value === null) return false
  const { san, share } = value as Record<string, unknown>
  return typeof san === 'string' && typeof share === 'number'
}

function isPopularMistake(value: unknown): value is PopularMistake {
  if (!isAlsoGood(value)) return false
  const { loss, line, why } = value as unknown as Record<string, unknown>
  return typeof loss === 'number' && (why === undefined || typeof why === 'string') && Array.isArray(line) && line.every((san) => typeof san === 'string')
}

// In a PGN they travel inside the move's comment, as arrows do:
//   [%also O-O:0.29,h3:0.04] [%miss dxe5:0.623:1.91:fxe5/Qh5+/g6] [%slip c3:0.337:0.51:e5]
//   [%why dxe5: abre a diagonal do seu rei. | c3: deixa passar o avanço do peão do rei.]
// A measured position with nothing to tell is [%also -].
export function writeAlternativeTags(alternatives: MoveAlternatives): string {
  const { also, miss, slip = [] } = alternatives
  const mistakes = (list: PopularMistake[]) => list.map((m) => `${m.san}:${m.share}:${m.loss}:${m.line.join('/')}`).join(',')
  const reasons = popularMistakes(alternatives).filter((m) => m.why)
  const tags: string[] = []
  if (also.length > 0) tags.push(`[%also ${also.map((m) => `${m.san}:${m.share}`).join(',')}]`)
  if (miss.length > 0) tags.push(`[%miss ${mistakes(miss)}]`)
  if (slip.length > 0) tags.push(`[%slip ${mistakes(slip)}]`)
  if (reasons.length > 0) tags.push(`[%why ${reasons.map((m) => `${m.san}: ${m.why}`).join(' | ')}]`)
  return tags.length > 0 ? tags.join(' ') : `[%also ${NOTHING}]`
}

const NOTHING = '-'

export interface AlternativeTags {
  also?: string
  miss?: string
  slip?: string
  why?: string
}

// Each field is the text inside its tag. Throws on a tag that does not read: a course must not lose
// them silently.
export function readAlternativeTags(tags: AlternativeTags): MoveAlternatives | null {
  if ([tags.also, tags.miss, tags.slip, tags.why].every((tag) => tag === undefined)) return null
  const reasons = readReasons(tags.why)
  const mistakes = (name: 'miss' | 'slip'): PopularMistake[] =>
    entriesOf(tags[name]).map((entry) => {
      const [san, share, loss, line, ...rest] = entry.split(':')
      if (!san || !isNumber(share) || !isNumber(loss) || line === undefined || rest.length > 0) throw new Error(`Marca [%${name}] ilegível: "${entry}"`)
      const why = reasons.get(san)
      reasons.delete(san)
      return { san, share: Number(share), loss: Number(loss), line: line.split('/').filter(Boolean), ...(why ? { why } : {}) }
    })
  const also = entriesOf(tags.also?.trim() === NOTHING ? '' : tags.also).map((entry) => {
    const [san, share, ...rest] = entry.split(':')
    if (!san || !isNumber(share) || rest.length > 0) throw new Error(`Marca [%also] ilegível: "${entry}"`)
    return { san, share: Number(share) }
  })
  const [miss, slip] = [mistakes('miss'), mistakes('slip')]
  if (reasons.size > 0) throw new Error(`Marca [%why] de um lance que não está em [%miss] nem em [%slip]: "${[...reasons.keys()].join(', ')}"`)
  return listed(also, miss, slip)
}

function readReasons(tag: string | undefined): Map<string, string> {
  const entries = (tag ?? '').replace(/\s+/g, ' ').split('|').map((entry) => entry.trim()).filter(Boolean)
  return new Map(
    entries.map((entry) => {
      const [, san, why] = /^([^:\s]+):\s*(.+)$/.exec(entry) ?? []
      if (!san || !why) throw new Error(`Marca [%why] ilegível: "${entry}"`)
      if (why.length > WHY_MAX_LENGTH) throw new Error(`O motivo de ${san} tem ${why.length} letras; o limite é ${WHY_MAX_LENGTH}.`)
      return [san, why]
    }),
  )
}

const entriesOf = (tag: string | undefined): string[] =>
  (tag ?? '').replace(/\s+/g, '').split(',').filter(Boolean)

const isNumber = (text: string | undefined): text is string => text !== undefined && text !== '' && Number.isFinite(Number(text))
