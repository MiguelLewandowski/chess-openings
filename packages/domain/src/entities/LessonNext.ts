import type { IChallengeBoard } from '../services/IChallengeBoard'
import { ChallengeError } from './Challenge'

// What the student does once the moves of a line are over: what is on the board, in one sentence, and
// the next moves with the reason for each. Written in the lesson's file as three tags:
//   [Next "Um peão a mais e o rei preto no meio | O-O: o rei sai do centro | Re1: mira a coluna aberta"]
//   [NextReply "d6"]   what the other side usually plays there; may be left out
//   [NextElse "Se ...d6 vier antes, jogue c3."]   for a game where the idea of the line never comes
// A line that ends in mate has the sentence alone, with or without its [NextElse].
export const LESSON_NEXT_MAX_STEPS = 3
export const LESSON_NEXT_MAX_WORDS = 16
export const LESSON_NEXT_STEP_MAX_WORDS = 12
export const LESSON_NEXT_ELSE_MAX_WORDS = 25

export interface LessonNextStep {
  // In English letters, as in any PGN.
  san: string
  from: string
  to: string
  why: string
}

export interface LessonNext {
  sentence: string
  // Empty only when the line ends in mate.
  steps: LessonNextStep[]
  // In English letters: a game played on from here starts after it.
  reply: string | null
  otherwise: string | null
}

// The three tags as the file has them.
export interface LessonNextTags {
  next?: string
  reply?: string
  otherwise?: string
}

// Undefined when the file does not say (what is stored stays) and null when it says there is none.
// `fen`: where the line ends. The steps are a plan, so they are played one after the other while the
// other side passes; one that cannot be played is refused, never drawn.
export function readLessonNext(tags: LessonNextTags, { fen, side }: { fen: string; side: 'WHITE' | 'BLACK' }, board: IChallengeBoard): LessonNext | null | undefined {
  const [reply, otherwise] = [tags.reply?.trim(), tags.otherwise?.trim()]
  if (!tags.next?.trim()) {
    if (reply || otherwise) throw new ChallengeError(`[${reply ? 'NextReply' : 'NextElse'}] só vale junto de [Next]`)
    return tags.next === undefined ? undefined : null
  }
  const [first, ...written] = tags.next.split('|')
  const sentence = short(first, LESSON_NEXT_MAX_WORDS, '[Next] a frase')
  const mate = board.status(fen) === 'mate'
  if (mate && (written.length > 0 || reply)) throw new ChallengeError(`[${written.length > 0 ? 'Next' : 'NextReply'}] a linha acaba em mate: não há lance seguinte`)
  if (!mate && (written.length === 0 || written.length > LESSON_NEXT_MAX_STEPS)) throw new ChallengeError(`[Next] precisa de 1 a ${LESSON_NEXT_MAX_STEPS} lances depois da frase, e tem ${written.length}`)
  if (!mate && !otherwise) throw new ChallengeError('[Next] precisa de [NextElse], o que jogar se o golpe não vier. Só uma linha que acaba em mate pode ficar sem ele')

  let position = fen
  const steps = written.map((step) => {
    const colon = step.indexOf(':')
    if (colon < 0) throw new ChallengeError(`[Next] quer "lance: motivo", e tem "${step.trim()}"`)
    const san = step.slice(0, colon).trim()
    const why = short(step.slice(colon + 1), LESSON_NEXT_STEP_MAX_WORDS, `[Next] o motivo de ${san}`)
    const mine = withTurn(position, side)
    const move = board.moves(mine).find((legal) => plain(legal.san) === plain(san))
    const after = move && board.play(mine, move.san)
    if (!move || !after) throw new ChallengeError(`[Next] ${san} não é um lance possível depois da linha`)
    position = after
    // A line may end with the other king in check: with the turn passed, every move would look like one.
    return { san: /[+#]$/.test(san) ? move.san : plain(move.san), from: move.from, to: move.to, why }
  })
  return {
    sentence,
    steps,
    reply: reply ? replyOf(reply, { fen, side }, board) : null,
    otherwise: otherwise ? short(otherwise, LESSON_NEXT_ELSE_MAX_WORDS, '[NextElse] o texto') : null,
  }
}

function replyOf(san: string, { fen, side }: { fen: string; side: 'WHITE' | 'BLACK' }, board: IChallengeBoard): string {
  const theirs = fen !== withTurn(fen, side)
  const move = theirs ? board.moves(fen).find((legal) => plain(legal.san) === plain(san)) : undefined
  if (!move) throw new ChallengeError(`[NextReply] ${san} não é uma resposta possível depois da linha`)
  return move.san
}

// The tags that give the same plan back.
export const writeLessonNext = ({ sentence, steps, reply, otherwise }: LessonNext): LessonNextTags => ({
  next: [sentence, ...steps.map(({ san, why }) => `${san}: ${why}`)].join(' | '),
  ...(reply && { reply }),
  ...(otherwise && { otherwise }),
})

// From the database, where it is kept as JSON.
export function parseLessonNext(value: unknown): LessonNext | null {
  const { sentence, steps, reply, otherwise } = (value ?? {}) as Partial<LessonNext>
  if (typeof sentence !== 'string' || !Array.isArray(steps) || !steps.every(isStep)) return null
  return { sentence, steps: steps.map(({ san, from, to, why }) => ({ san, from, to, why })), reply: reply ?? null, otherwise: otherwise ?? null }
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
  if (words.length === 0) throw new ChallengeError(`${name} está em branco`)
  if (words.length > max) throw new ChallengeError(`${name} tem ${words.length} palavras (o limite é ${max})`)
  return words.join(' ')
}
