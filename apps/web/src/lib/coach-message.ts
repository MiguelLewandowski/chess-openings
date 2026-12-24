import type { Language, MoveSummary } from '@chess-openings/domain'
import { format } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { sanToLanguage, toWords } from './notation-words'
import type { NotationStyle } from './notation-preference'

type NarrationMessages = Messages['chess']['narration']

// The generic lines of the coach, said when a move has no comment of its own.
export type NarrationKey = 'yourTurn' | 'illegalMove' | 'lessonCompleted' | 'watchBlunder' | 'watchStart' | 'guidedStart' | 'guidedStepStart' | 'guidedReplyStart' | 'followArrow' | 'watchDone' | 'hintPiece'
// The ones that name a move.
export type MoveNarrationKey = 'hintMove' | 'goodMove' | 'alsoGood' | 'alsoServes' | 'alsoFollow' | 'lineMove' | 'opponentMove' | 'opponentPlayed' | 'previousMove' | 'notTheory'

// What the coach is saying, kept apart from how it reads. The store holds this, not text: the
// interface language and the notation style are the screen's, and the course comments are in
// the course's language whatever the interface shows.
export type CoachLine =
  | { kind: 'text'; text: string } // the course's own words: a move comment or a card question
  | { kind: 'copy'; key: NarrationKey }
  | { kind: 'move'; key: MoveNarrationKey; san: string; fenAfter: string } // `san` as chess.js writes it

export const coachLine = {
  text: (text: string): CoachLine => ({ kind: 'text', text }),
  copy: (key: NarrationKey): CoachLine => ({ kind: 'copy', key }),
  move: (key: MoveNarrationKey, san: string, fenAfter: string): CoachLine => ({ kind: 'move', key, san, fenAfter }),
}

// The coach narration for a move, or null when there is none usable: either
// missing, or a raw "Erro" annotation carried over from the PGN import that
// should not be shown to the student.
export function coachComment(move: Pick<MoveSummary, 'coachInsights'>): string | null {
  const comment = move.coachInsights?.comment
  if (!comment || comment.includes('Erro')) return null
  return comment
}

// A move numbered and in the letters of `language` ("2.Cf3", "2.Nf3", "1...e5"). The number is
// what lets the screen read a pawn move ("e5") as a move rather than a square.
export function moveLabel(san: string, fenAfter: string, language: Language): string {
  const move = sanToLanguage(san, language)
  const [, sideToMove, , , , fullmove] = fenAfter.split(' ')
  const counter = Number(fullmove)
  if (!Number.isInteger(counter) || counter < 1 || (sideToMove !== 'w' && sideToMove !== 'b')) return move
  // Black to move: White just played. White to move: Black did, under the previous number.
  return sideToMove === 'b' ? `${counter}.${move}` : `${counter - 1}...${move}`
}

export interface NarrationContext {
  messages: NarrationMessages
  // The interface language: the generic lines are said in it.
  locale: Language
  // The course language: its comments, and the letters of the moves named in notation, so they
  // match the comments next to them.
  courseLanguage: Language
  style: NotationStyle
}

// The line as the student reads it, with the language it is written in (for the glossary).
export function narrationText(line: CoachLine, { messages, locale, courseLanguage, style }: NarrationContext): { text: string; language: Language } {
  if (line.kind === 'text') {
    return { text: style === 'words' ? toWords(line.text, courseLanguage) : line.text, language: courseLanguage }
  }
  if (line.kind === 'copy') return { text: messages[line.key], language: locale }

  // Spelled out, the move joins the sentence, so it is read in the sentence's language.
  const move =
    style === 'words' ? toWords(moveLabel(line.san, line.fenAfter, locale), locale) : moveLabel(line.san, line.fenAfter, courseLanguage)
  return { text: format(messages[line.key], { move }), language: locale }
}
