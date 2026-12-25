import { foldText, type BoardMatch } from '@chess-openings/domain'
import { CHESS_WORDS, COMMON_WORDS, OPENING_NAMES, SYNONYMS } from './dictionary'
import { likeness, structureNames, type Likeness } from './position-match'
import { placedTerms, questionTerms, terms } from './terms'

// Finds the moments of a teacher's classes that answer a question. Three signals: the words (BM25
// over the speech and the title), a chess dictionary and the board itself. An empty list is an
// answer too: the classes have nothing near it.

export interface SearchableExcerpt {
  id: string
  title: string
  text: string
  boards: string[]
}

export interface LectureHit<T> {
  excerpt: T
  match: BoardMatch
  // The part of the text that answers, never the whole of a long one.
  shown: string
}

// One thing the student said, with every word that would say it.
interface Idea {
  label: string
  words: Map<string, number>
  weight: number
  common: boolean
  subject?: boolean
}

interface WordScore {
  score: number
  coverage: number
}

const K1 = 1.2
const B = 0.6
const TITLE_WEIGHT = 0.35
const SYNONYM_WEIGHT = 0.45
const RANK_SMOOTHING = 10
const BOARD_RANK_WEIGHT = 1.5
const MIN_CONFIDENCE = 0.4
// Asked of a question with nothing of chess in it.
const MIN_CONFIDENCE_OFF_TOPIC = 0.75
// A word no class ever used and chess does not know ("uso", "receita") weighs less against a match.
const UNKNOWN_WORD_WEIGHT = 0.6
const RANKED = 60
const BOARD_CONFIDENCE: Record<Exclude<BoardMatch, null>, number> = { same: 0.95, near: 0.7, structure: 0.5 }
export const WINDOW_WORDS = 110

export function lectureSearch<T extends SearchableExcerpt>(excerpts: readonly T[]) {
  const common = new Set(terms(COMMON_WORDS))
  const openings = new Set(terms(OPENING_NAMES))
  const chess = new Set([...terms(CHESS_WORDS), ...openings])
  const frequencies = excerpts.map(({ text, title }) => {
    const counts = new Map<string, number>()
    const add = (words: string[], weight: number) => words.forEach((word) => counts.set(word, (counts.get(word) ?? 0) + weight))
    add(terms(text), 1)
    add(terms(title), TITLE_WEIGHT)
    return counts
  })
  const documents = new Map<string, number>()
  for (const counts of frequencies) for (const word of counts.keys()) documents.set(word, (documents.get(word) ?? 0) + 1)
  const lengths = frequencies.map((counts) => [...counts.values()].reduce((sum, count) => sum + count, 0))
  const meanLength = lengths.reduce((sum, length) => sum + length, 0) / Math.max(1, lengths.length)
  const rarity = (word: string): number => {
    const found = documents.get(word) ?? 0
    return Math.log(1 + (excerpts.length - found + 0.5) / (found + 0.5))
  }

  const weightOf = (word: string): number => rarity(word) * (documents.has(word) || chess.has(word) || /\d/.test(word) ? 1 : UNKNOWN_WORD_WEIGHT)

  function ideasOf(question: string, extra: string[]): Idea[] {
    const plain = foldText(question)
    const ideas = new Map<string, Idea>(questionTerms(question).map((word) => [word, { label: word, words: new Map([[word, 1]]), weight: weightOf(word), common: common.has(word) }]))
    const own = new Set(ideas.keys())
    for (const { when, add, weight = SYNONYM_WEIGHT, subject } of SYNONYMS) {
      const match = when.exec(plain)
      if (!match) continue
      const words = [...new Set(terms(add))]
      if (subject) {
        ideas.set(`#${add}`, { label: match[0], words: new Map(words.map((word) => [word, 0.8])), weight: 5, common: false, subject: true })
        continue
      }
      const owners = terms(match[0]).flatMap((word) => ideas.get(word) ?? [])
      // A synonym also covers the word that called it, at a discount.
      for (const word of words) if (!own.has(word)) for (const owner of owners) owner.words.set(word, Math.max(owner.words.get(word) ?? 0, weight))
      if (owners.length === 0) ideas.set(`#${add}`, { label: words[0], words: new Map(words.map((word) => [word, weight])), weight: 2, common: true })
    }
    for (const name of extra) {
      const words = terms(name)
      const last = words[words.length - 1]
      ideas.set(`@${name}`, { label: name, words: new Map(words.map((word) => [word, word === last ? 1 : 0.2])), weight: rarity(last), common: false })
    }
    return [...ideas.values()]
  }

  function scoreWords(ideas: Idea[], at: number): WordScore {
    const total = ideas.reduce((sum, idea) => sum + (idea.common ? 0 : idea.weight), 0)
    const found = new Set<string>()
    let score = 0
    let covered = 0
    for (const idea of ideas) {
      const hits = [...idea.words]
        .flatMap(([word, weight]) => {
          const count = frequencies[at].get(word) ?? 0
          const points = (weight * rarity(word) * (count * (K1 + 1))) / (count + K1 * (1 - B + (B * lengths[at]) / meanLength))
          return count > 0 ? [{ points, weight, count }] : []
        })
        .sort((a, b) => b.points - a.points)
      if (hits.length === 0) continue
      // The best word plus a little of the others: synonyms never add up to more than the thing itself.
      score += (hits[0].points + 0.3 * hits.slice(1, 4).reduce((sum, hit) => sum + hit.points, 0)) * (idea.common ? 0.5 : 1)
      if (idea.subject && hits.length < 2) continue
      if (!idea.common) covered += idea.weight * Math.min(1, Math.max(...hits.map((hit) => hit.weight * Math.min(1, hit.count))) + (hits.length > 2 ? 0.15 : 0))
      found.add(idea.label)
    }
    const otherOpening = ideas.some((idea) => openings.has(idea.label) && !found.has(idea.label))
    return { score, coverage: total > 0 ? (covered / total) * (otherOpening ? 0.5 : 1) : 0 }
  }

  // Without a board, only the words are searched.
  function search({ question, fen, limit }: { question: string; fen?: string; limit: number }): LectureHit<T>[] {
    const ideas = ideasOf(question, fen ? structureNames(fen) : [])
    const specific = ideas.some((idea) => !idea.common)
    const words = excerpts.map((_, at) => ({ at, ...scoreWords(ideas, at) }))
    const boards = fen ? excerpts.map(({ boards: shown }, at) => ({ at, ...closest(fen, shown) })) : []

    const ranks = new Map<number, number>()
    const add = (at: number, rank: number, weight: number) => ranks.set(at, (ranks.get(at) ?? 0) + weight / (RANK_SMOOTHING + rank))
    ranked(words).forEach(({ at, rank }) => add(at, rank, specific || !fen ? 1 : 0.2))
    ranked(boards).forEach(({ at, rank }) => add(at, rank, BOARD_RANK_WEIGHT))

    const aboutChess = !!fen || questionTerms(question).some((word) => chess.has(word) || /^(?:[rdtbc]?[a-h][1-8]|[a-h]x[a-h][1-8]|o-o(?:-o)?)$/.test(word))
    const confidence = (at: number): number => {
      const text = specific ? words[at].coverage : 0
      const match = boards[at]?.match
      return 1 - (1 - text) * (1 - (match ? BOARD_CONFIDENCE[match] : 0) * (specific ? 0.8 : 1))
    }
    return [...ranks]
      .sort((a, b) => b[1] - a[1])
      .filter(([at]) => confidence(at) >= (aboutChess ? MIN_CONFIDENCE : MIN_CONFIDENCE_OFF_TOPIC))
      .slice(0, limit)
      .map(([at]) => ({ excerpt: excerpts[at], match: boards[at]?.match ?? null, shown: windowOf(excerpts[at].text, ideas) }))
  }

  // The stretch of a long excerpt with most of what was asked: its first words are often about
  // something else.
  function windowOf(text: string, ideas: Idea[]): string {
    const words = [...text.matchAll(/\S+/g)]
    if (words.length <= WINDOW_WORDS) return text
    const value = new Map<string, number>()
    for (const idea of ideas) for (const [word, weight] of idea.words) value.set(word, Math.max(value.get(word) ?? 0, weight * rarity(word) * (idea.common ? 0.5 : 1)))
    const points = placedTerms(text).flatMap(({ term, index }) => (value.has(term) ? [{ term, index, points: value.get(term) ?? 0 }] : []))
    // Of the windows with the same words, the middle one: the sentence keeps its beginning and its end.
    let best = { first: 0, last: 0, score: 0 }
    for (let start = 0; start + WINDOW_WORDS <= words.length; start += 5) {
      const [from, to] = [words[start].index, words[start + WINDOW_WORDS - 1].index]
      const seen = new Map<string, number>()
      for (const { term, index, points: worth } of points) if (index >= from && index <= to) seen.set(term, seen.has(term) ? (seen.get(term) ?? 0) + worth * 0.1 : worth)
      const score = [...seen.values()].reduce((sum, worth) => sum + worth, 0)
      if (score > best.score + 1e-9) best = { first: start, last: start, score }
      else if (score > best.score - 1e-9) best.last = start
    }
    const start = Math.floor((best.first + best.last) / 2)
    const last = words[start + WINDOW_WORDS - 1]
    return text.slice(words[start].index, last.index + last[0].length)
  }

  return { search }
}

function closest(fen: string, boards: string[]): Likeness {
  return boards.map((board) => likeness(fen, board)).reduce((best, next) => (next.score > best.score ? next : best), { score: 0, match: null })
}

// Best first; the same score is the same rank, or the order of the file would decide.
function ranked<S extends { at: number; score: number }>(scores: S[]): { at: number; rank: number }[] {
  const sorted = scores.filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, RANKED)
  let rank = 0
  return sorted.map(({ at, score }, i) => {
    if (i === 0 || score < sorted[i - 1].score - 1e-9) rank = i + 1
    return { at, rank }
  })
}
