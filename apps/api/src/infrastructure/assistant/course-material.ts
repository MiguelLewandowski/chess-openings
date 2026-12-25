import { boardKey, type EngineNote } from '@chess-openings/domain'
import { ChessWrapper } from '../chess'
import { play } from './board'

// The two files a course's material comes in, read and checked before anything reaches the database.

// One stretch of a class. `words` are [second, word, sure]: 1 when two transcriptions agree on it.
export interface MaterialExcerpt {
  key: string
  title: string
  url: string
  startsAt: number
  text: string
  boards: string[]
  words: [number, string, 0 | 1][]
}

export interface ReadExcerpts {
  excerpts: MaterialExcerpt[]
  // Advertising, or a class the teacher did not release: `"skip": true` in the file.
  skipped: number
  problems: string[]
}

export interface ReadNotes {
  notes: { position: string; lines: EngineNote[] }[]
  problems: string[]
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
const isSecond = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function parse(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function wordsOf(value: unknown): MaterialExcerpt['words'] | null {
  if (!Array.isArray(value)) return null
  const words = value.map((entry: unknown): MaterialExcerpt['words'][number] | null => {
    if (!Array.isArray(entry)) return null
    const [second, word, sure] = entry as unknown[]
    return isSecond(second) && isText(word) ? [second, word, sure === 1 ? 1 : 0] : null
  })
  return words.every((word) => word !== null) ? words : null
}

// What is wrong with a row, or null.
function problemOf(row: Record<string, unknown>): string | null {
  for (const field of ['key', 'title', 'text']) if (!isText(row[field])) return `sem "${field}"`
  if (!isText(row.url) || !/^https:\/\//.test(row.url)) return 'o "url" precisa começar com https://'
  if (!isSecond(row.startsAt)) return '"startsAt" precisa ser um segundo do vídeo'
  if (!Array.isArray(row.boards) || !row.boards.every((board) => typeof board === 'string' && ChessWrapper.fenProblem(board) === null)) return 'posição que não é um FEN em "boards"'
  if (!wordsOf(row.words)) return '"words" precisa ser uma lista de [segundo, palavra, 0 ou 1]'
  return null
}

export function readExcerpts(jsonl: string): ReadExcerpts {
  const read: ReadExcerpts = { excerpts: [], skipped: 0, problems: [] }
  const keys = new Set<string>()
  jsonl.split(/\r?\n/).forEach((line, at) => {
    if (!line.trim()) return
    const row = parse(line)
    if (isRecord(row) && row.skip === true) {
      read.skipped++
      return
    }
    const problem = isRecord(row) ? (problemOf(row) ?? (keys.has(row.key as string) ? `"key" repetida: ${String(row.key)}` : null)) : 'não é um objeto JSON'
    if (problem || !isRecord(row)) {
      read.problems.push(`trechos, linha ${at + 1}: ${problem}`)
      return
    }
    keys.add(row.key as string)
    read.excerpts.push({
      key: row.key as string,
      title: row.title as string,
      url: row.url as string,
      startsAt: Math.floor(row.startsAt as number),
      text: row.text as string,
      boards: row.boards as string[],
      words: wordsOf(row.words) ?? [],
    })
  })
  return read
}

function lineOf(value: unknown, position: string): EngineNote | null {
  if (!isRecord(value) || !Array.isArray(value.san) || value.san.length === 0 || typeof value.cp !== 'number') return null
  let fen = `${position} 0 1`
  for (const san of value.san as unknown[]) {
    const move = typeof san === 'string' ? play(fen, san) : null
    if (!move) return null
    fen = move.after
  }
  return { san: value.san as string[], cp: value.cp, mate: typeof value.mate === 'number' ? value.mate : null }
}

// { "<board, side, castling, en passant>": [{ san, cp, mate }] }, best line first.
export function readNotes(json: string): ReadNotes {
  const file = parse(json)
  if (!isRecord(file)) return { notes: [], problems: ['motor: o arquivo não é um objeto JSON de posição para linhas'] }
  const read: ReadNotes = { notes: [], problems: [] }
  for (const [position, value] of Object.entries(file)) {
    const lines = Array.isArray(value) ? value.map((line) => lineOf(line, position)) : []
    if (ChessWrapper.fenProblem(`${position} 0 1`)) read.problems.push(`motor: "${position}" não é uma posição`)
    else if (lines.length === 0 || lines.some((line) => line === null)) read.problems.push(`motor: linha impossível em ${position}`)
    else read.notes.push({ position: boardKey(position), lines: lines.flatMap((line) => line ?? []) })
  }
  return read
}
