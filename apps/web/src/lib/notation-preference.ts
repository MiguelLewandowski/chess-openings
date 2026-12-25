import type { Language } from '@chess-openings/domain'
import type { NotationStyle } from './notation-style'
import { toWords } from './notation-words'

// The student's choice, with the reading in words beside it. Who only needs the choice takes it from
// notation-style.ts: the words of the three languages are not small.
export * from './notation-style'

export function formatMoves(text: string, style: NotationStyle, language: Language): string {
  return style === 'words' ? toWords(text, language) : text
}
