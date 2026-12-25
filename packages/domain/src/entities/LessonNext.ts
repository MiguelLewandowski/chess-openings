import type { IChallengeBoard } from '../services/IChallengeBoard'
import { ChallengeError } from './Challenge'

// What the student does once the moves of a line are over: what is on the board, in one sentence, and
// the next moves with the reason for each. Written in the lesson's file as
//   [Next "Um peão a mais e o rei preto no meio | O-O: o rei sai do centro | Re1: mira a coluna aberta"]
export const LESSON_NEXT_MAX_STEPS = 3
export const LESSON_NEXT_MAX_WORDS = 16
export const LESSON_NEXT_STEP_MAX_WORDS = 12

export interface LessonNextStep {
  // In English letters, as in any PGN.
  san: string
  from: string
  to: string
  why: string
}

export interface LessonNext {
  sentence: string
  steps: LessonNextStep[]
}

// Undefined when the file does not say (what is stored stays) and null when it says there is none.
// `fen`: where the line ends. The steps are a plan, so they are played one after the other while the
// other side passes; one that cannot be played is refused, never drawn.
export function readLessonNext(raw: string | undefined, { fen, side }: { fen: string; side: 'WHITE' | 'BLACK' }, board: IChallengeBoard): LessonNext | null | undefined {
  if (raw === undefined) return undefined
  if (raw.trim() === '') return null
  const [first, ...written] = raw.split('|')
  const sentence = short(first, LESSON_NEXT_MAX_WORDS, 'a frase')
  if (written.length === 0 || written.length > LESSON_NEXT_MAX_STEPS) throw new ChallengeError(`[Next] precisa de 1 a ${LESSON_NEXT_MAX_STEPS} lances depois da frase, e tem ${written.length}`)

  let position = fen
  const steps = written.map((step) => {
    const colon = step.indexOf(':')
    if (colon < 0) throw new ChallengeError(`[Next] quer "lance: motivo", e tem "${step.trim()}"`)
    const san = step.slice(0, colon).trim()
    const why = short(step.slice(colon + 1), LESSON_NEXT_STEP_MAX_WORDS, `o motivo de ${san}`)
    const mine = withTurn(position, side)
    const move = board.moves(mine).find((legal) => plain(legal.san) === plain(san))
    const after = move && board.play(mine, move.san)
    if (!move || !after) throw new ChallengeError(`[Next] ${san} não é um lance possível depois da linha`)
    position = after
    return { san: move.san, from: move.from, to: move.to, why }
  })
  return { sentence, steps }
}

// The value of the tag that gives the same plan back.
export const writeLessonNext = ({ sentence, steps }: LessonNext): string => [sentence, ...steps.map(({ san, why }) => `${san}: ${why}`)].join(' | ')

// From the database, where it is kept as JSON.
export function parseLessonNext(value: unknown): LessonNext | null {
  const { sentence, steps } = (value ?? {}) as Partial<LessonNext>
  return typeof sentence === 'string' && Array.isArray(steps) && steps.length > 0 && steps.every(isStep) ? { sentence, steps: steps.map(({ san, from, to, why }) => ({ san, from, to, why })) } : null
}

const isStep = (step: unknown): step is LessonNextStep =>
  typeof step === 'object' && step !== null && ['san', 'from', 'to', 'why'].every((key) => typeof (step as Record<string, unknown>)[key] === 'string')

const plain = (san: string) => san.replace(/[+#!?]+$/, '')

// The same board with this side to play: the other one passes, and with it goes its en passant.
export function withTurn(fen: string, side: 'WHITE' | 'BLACK'): string {
  const [pieces, turn, castling, enPassant, half, number] = fen.split(' ')
  const wanted = side === 'WHITE' ? 'w' : 'b'
  return [pieces, wanted, castling, turn === wanted ? enPassant : '-', half, number].join(' ')
}

function short(text: string, max: number, name: string): string {
  const words = text.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) throw new ChallengeError(`[Next] está sem ${name}`)
  if (words.length > max) throw new ChallengeError(`[Next] ${name} tem ${words.length} palavras (o limite é ${max})`)
  return words.join(' ')
}
