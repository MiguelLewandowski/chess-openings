import { sentencesOf } from './coach-voice'

// What a question says: the position in a few words and, last, what is asked. Without a card of the
// author's the page asks its plain question (`question` null).
export interface QuestionText {
  context: string
  question: string | null
}

// Inside a lesson a card longer than this gives way to the plain question; by itself it is whole.
const CARD_WORDS = 40

interface QuestionInput {
  // The author's card about the position.
  card: string | null
  // What the lesson says of the move the question answers.
  reply: string | null
  // The answer, as chess.js writes it: a sentence that names its square would give it away.
  answer: string
  // The card opened by itself, not in the middle of the line.
  alone: boolean
}

export function questionText({ card, reply, answer, alone }: QuestionInput): QuestionText {
  const text = card?.replace(/\s+/g, ' ').trim()
  if (text && (alone || text.split(' ').length <= CARD_WORDS)) {
    const sentences = sentencesOf(text)
    const asked = sentences.findLastIndex((sentence) => sentence.endsWith('?'))
    if (asked < 0) return { context: '', question: text }
    return { context: sentences.filter((_, index) => index !== asked).join(' '), question: sentences[asked] }
  }
  const square = answer.match(/[a-h][1-8](?=[^a-h1-8]*$)/)?.[0]
  return { context: reply && !(square && reply.includes(square)) ? reply : '', question: null }
}
