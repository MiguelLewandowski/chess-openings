// The other moves a student may play where the course has its own: the ones that are as good
// (`also`: not a mistake, the course only asks for its move) and the popular mistakes (`miss`,
// with the line that punishes them). Kept on the course's move, in Move.alternatives.

export interface AlsoGoodMove {
  san: string
  // How often players of the course's level play it in this position, 0–1.
  share: number
}

export interface PopularMistake {
  san: string
  share: number
  // Pawns given away against the course's move.
  loss: number
  // What happens next, SAN, starting with the opponent's reply.
  line: string[]
}

export interface MoveAlternatives {
  also: AlsoGoodMove[]
  miss: PopularMistake[]
}

export const ALSO_GOOD_MAX_LOSS = 0.3
export const MISS_MIN_LOSS = 1
export const MISS_MIN_SHARE = 0.05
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

// Null when the position has nothing to tell: no move as good and no popular mistake.
export function alternativesTo(book: MeasuredMove, others: readonly MeasuredMove[]): MoveAlternatives | null {
  const rated = others
    .filter((m) => m.san !== book.san)
    // Rounded first: 0.42 - 0.12 must be 0.30, not a hair above it.
    .map((m) => ({ ...m, loss: round(book.evaluation - m.evaluation, 2), share: round(m.share, 3) }))
    .sort((a, b) => b.share - a.share)
  const also = rated.filter((m) => m.loss <= ALSO_GOOD_MAX_LOSS).map(({ san, share }) => ({ san, share }))
  const miss = rated
    .filter((m) => m.share >= MISS_MIN_SHARE && m.loss >= MISS_MIN_LOSS)
    .map(({ san, share, loss, line }) => ({ san, share, loss, line: punishingLine(line) }))
    .filter((m) => m.line.length > 0)
  return also.length > 0 || miss.length > 0 ? { also, miss } : null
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
  const { also, miss } = value as { also?: unknown; miss?: unknown }
  if (!Array.isArray(also) || !Array.isArray(miss)) return null
  return also.every(isAlsoGood) && miss.every(isPopularMistake) ? { also, miss } : null
}

function isAlsoGood(value: unknown): value is AlsoGoodMove {
  if (typeof value !== 'object' || value === null) return false
  const { san, share } = value as Record<string, unknown>
  return typeof san === 'string' && typeof share === 'number'
}

function isPopularMistake(value: unknown): value is PopularMistake {
  if (!isAlsoGood(value)) return false
  const { loss, line } = value as unknown as Record<string, unknown>
  return typeof loss === 'number' && Array.isArray(line) && line.every((san) => typeof san === 'string')
}

// In a PGN they travel inside the move's comment, as arrows do:
//   [%also O-O:0.29,h3:0.04] [%miss dxe5:0.623:1.91:fxe5/Qh5+/g6]
export function writeAlternativeTags({ also, miss }: MoveAlternatives): string {
  const tags: string[] = []
  if (also.length > 0) tags.push(`[%also ${also.map((m) => `${m.san}:${m.share}`).join(',')}]`)
  if (miss.length > 0) tags.push(`[%miss ${miss.map((m) => `${m.san}:${m.share}:${m.loss}:${m.line.join('/')}`).join(',')}]`)
  return tags.join(' ')
}

// `also` and `miss` are the text inside each tag. Throws on a tag that does not read: a course
// must not lose them silently.
export function readAlternativeTags(tags: { also?: string; miss?: string }): MoveAlternatives | null {
  const also = entriesOf(tags.also).map((entry) => {
    const [san, share, ...rest] = entry.split(':')
    if (!san || !isNumber(share) || rest.length > 0) throw new Error(`Marca [%also] ilegível: "${entry}"`)
    return { san, share: Number(share) }
  })
  const miss = entriesOf(tags.miss).map((entry) => {
    const [san, share, loss, line, ...rest] = entry.split(':')
    if (!san || !isNumber(share) || !isNumber(loss) || !line || rest.length > 0) throw new Error(`Marca [%miss] ilegível: "${entry}"`)
    return { san, share: Number(share), loss: Number(loss), line: line.split('/') }
  })
  return also.length > 0 || miss.length > 0 ? { also, miss } : null
}

const entriesOf = (tag: string | undefined): string[] =>
  (tag ?? '').replace(/\s+/g, '').split(',').filter(Boolean)

const isNumber = (text: string | undefined): text is string => text !== undefined && text !== '' && Number.isFinite(Number(text))
