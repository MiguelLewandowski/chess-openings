// Where the teacher says in a video what the move's comment says: the video, the second the
// explanation starts and, when there is one, a short sentence of theirs. Kept beside the comment,
// in Move.coachInsights. In a PGN it travels in the move's comment, one per move:
//   [%src https://video.example.com/watch?v=abc 246 "the sentence"]
export interface MoveSource {
  url: string
  // Seconds from the beginning of the video.
  start: number
  quote?: string
}

export const SOURCE_URL_MAX_LENGTH = 300
export const SOURCE_QUOTE_MAX_LENGTH = 160

// A PGN tag ends at the first "]" and a comment at the first "}", with no escape of their own, and
// the sentence ends at its quote: inside the tag these are written as in an address.
const RESERVED = /[%"[\]{}]/g
const ESCAPED = /%(?:25|22|5B|5D|7B|7D)/gi
const escape = (text: string): string => text.replace(RESERVED, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
const unescape = (text: string): string => text.replace(ESCAPED, (code) => String.fromCharCode(parseInt(code.slice(1), 16)))

export const writeSourceTag = ({ url, start, quote }: MoveSource): string => `[%src ${url} ${start}${quote ? ` "${escape(quote)}"` : ''}]`

// `tag` is the text inside it. Throws, saying why, when it is not a source.
export function readSourceTag(tag: string | undefined): MoveSource | null {
  if (tag === undefined) return null
  const [, url, start, quote] = /^(\S+)\s+(\d{1,6})(?:\s+"([^"]*)")?$/.exec(tag.trim()) ?? []
  if (!url) throw new Error('escreva o endereço do vídeo, o segundo e, se houver, a frase entre aspas')
  const sentence = unescape(quote ?? '').replace(/\s+/g, ' ').trim()
  if (sentence.length > SOURCE_QUOTE_MAX_LENGTH) throw new Error(`a frase tem ${sentence.length} letras (o limite é ${SOURCE_QUOTE_MAX_LENGTH})`)
  return { url: videoAddress(url), start: Number(start), ...(sentence ? { quote: sentence } : {}) }
}

// It becomes a link and a frame of the page: https only, with nobody's password in it.
function videoAddress(raw: string): string {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('o endereço do vídeo não é válido')
  }
  if (url.protocol !== 'https:') throw new Error('o endereço do vídeo precisa começar com https://')
  if (url.username || url.password) throw new Error('o endereço do vídeo não pode levar usuário e senha')
  // What URL leaves as it is and would end the tag; in an address the code means the same.
  const address = url.href.replace(/["[\]{}]/g, escape)
  if (address.length > SOURCE_URL_MAX_LENGTH) throw new Error(`o endereço do vídeo tem ${address.length} letras (o limite é ${SOURCE_URL_MAX_LENGTH})`)
  return address
}

// What the database (a free JSON column) or the network handed over; anything else is null.
export function parseMoveSource(value: unknown): MoveSource | null {
  if (typeof value !== 'object' || value === null) return null
  const { url, start, quote } = value as Record<string, unknown>
  if (typeof url !== 'string' || typeof start !== 'number' || (quote !== undefined && typeof quote !== 'string')) return null
  try {
    return readSourceTag(writeSourceTag({ url, start, quote }).slice('[%src '.length, -1))
  } catch {
    return null
  }
}

// "4:06", "1:02:15".
export function videoMinute(start: number): string {
  const [hours, minutes, seconds] = [Math.floor(start / 3600), Math.floor(start / 60) % 60, start % 60]
  const two = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${two(minutes)}:${two(seconds)}` : `${minutes}:${two(seconds)}`
}
