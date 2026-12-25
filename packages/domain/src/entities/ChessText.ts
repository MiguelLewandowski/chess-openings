// Moves inside a sentence. No board here: only what the letters say.

const SAN_SOURCE = String.raw`(?<![A-Za-z\d])(?:(\d{1,3})\.(\.\.)?\s?)?((?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?|O-O-O|O-O)[+#]?)(?![A-Za-z\d])`

export interface WrittenMove {
  san: string
  index: number
  raw: string
  number: string | null
  // "5...c4"
  byBlack: boolean
}

export const bareSan = (san: string): string => san.replace(/[+#]/g, '')

export function writtenMoves(text: string): WrittenMove[] {
  return [...text.matchAll(new RegExp(SAN_SOURCE, 'g'))].map((m) => ({ san: bareSan(m[3]), index: m.index, raw: m[0].trim(), number: m[1] ?? null, byBlack: !!m[2] }))
}

const ENGLISH_LETTER: Record<string, string> = { C: 'N', D: 'Q', T: 'R', A: 'B' }

// Portuguese and Spanish piece letters become the ones the lessons store: Cxe4 -> Nxe4.
export const inEnglishLetters = (text: string): string =>
  text
    .replace(/(?<![A-Za-z\d])([CDTA])(?=[a-h]?[1-8]?x?[a-h][1-8](?![A-Za-z\d]))/g, (_, letter: string) => ENGLISH_LETTER[letter])
    .replace(/(?<![\w-])(?:0-0-0|o-o-o)(?![\w-])/g, 'O-O-O')
    .replace(/(?<![\w-])(?:0-0|o-o)(?![\w-])/g, 'O-O')

export const namesMove = (text: string, san: string): boolean =>
  writtenMoves(inEnglishLetters(text)).some((move) => move.san === bareSan(san))

export const countWords = (text: string): number => text.trim().split(/\s+/).filter((word) => /[\p{L}\d]/u.test(word)).length

export const foldText = (text: string): string => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'")
