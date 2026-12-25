import type { LectureExcerpt, SpokenWord } from './CourseAssistant'
import { foldText } from './ChessText'

// Where a sentence was said. The proof is copied from the tidied text ("Nf3"), the words with
// their times are the raw speech ("cavalo f3"): when they differ, the closest stretch of the same
// excerpt is still seconds away, while the excerpt's start can be half a minute early.

const key = (word: string): string => foldText(word).replace(/[^a-z0-9]/g, '')
const keysOf = (text: string): string[] => text.split(/\s+/).map(key).filter(Boolean)

// Early enough not to cut the sentence.
export const SPEECH_LEAD_SECONDS = 2
export const QUOTE_MIN_WORDS = 4
// Below this part of the proof found, the stretch gives the minute but is not quoted.
const QUOTE_MIN_MATCH = 0.75

// The same words in the same order, whatever the commas and accents.
export function saysExactly(text: string, sentence: string): boolean {
  const wanted = keysOf(sentence)
  return wanted.length > 0 && ` ${keysOf(text).join(' ')} `.includes(` ${wanted.join(' ')} `)
}

export interface Speech {
  second: number
  quote: string | null
}

export function findSpeech({ words, startsAt }: Pick<LectureExcerpt, 'words' | 'startsAt'>, proof: string): Speech {
  const wanted = keysOf(proof)
  const spoken = words.map((word) => ({ ...word, key: key(word.word) })).filter((word) => word.key)
  const stretch = closestStretch(spoken, wanted)
  if (!stretch) return { second: Math.max(0, Math.floor(startsAt - SPEECH_LEAD_SECONDS)), quote: null }
  const said = spoken.slice(stretch.from, stretch.to + 1)
  const quotable = stretch.found >= QUOTE_MIN_MATCH && said.length >= QUOTE_MIN_WORDS && said.every((word) => word.sure)
  return {
    second: Math.max(0, Math.floor(said[0].at - SPEECH_LEAD_SECONDS)),
    quote: quotable ? said.map((word) => word.word).join(' ') : null,
  }
}

type Keyed = SpokenWord & { key: string }

function closestStretch(spoken: Keyed[], wanted: string[]): { from: number; to: number; found: number } | null {
  let best: { from: number; to: number; found: number; score: number } | null = null
  for (let from = 0; from < spoken.length; from++) {
    const first = wanted.indexOf(spoken[from].key)
    if (first < 0) continue
    let next = first + 1
    let matches = 1
    let to = from
    for (let i = from + 1; i < spoken.length && i < from + wanted.length + 4 && next < wanted.length; i++) {
      const at = wanted.indexOf(spoken[i].key, next)
      if (at < 0 || at > next + 3) continue
      matches++
      next = at + 1
      to = i
    }
    const found = matches / wanted.length
    // Words in between that the proof does not have make a looser stretch.
    const score = found - (to - from + 1 - matches) * 0.02
    if (!best || score > best.score) best = { from, to, found, score }
  }
  return best
}
