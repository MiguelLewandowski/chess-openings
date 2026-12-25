import { writeAlternativeTags, writeLessonPart, writeShareTag, type LessonNextTags, type LessonPart, type MoveAlternatives } from '@chess-openings/domain'
import { STARTING_FEN, type Color, type LineNode } from '../chess/types'

export interface NoteOutput {
  text: string
  arrows: string[] // Lichess format, e.g. "Gd2d4"
  highlights: string[] // e.g. "Rd5"
  // Student's moves only: the others that are as good and the popular mistakes.
  alternatives?: MoveAlternatives | null
  // How often the move is played in its position (see MoveShare in the domain).
  share?: number | null
}

export interface ChapterOutput {
  title: string
  studyName?: string
  studentColor: Color
  initialFen: string
  roots: LineNode[]
  notes: Map<string, NoteOutput>
  preComment?: string // shown before the first move (the question of a card)
  trailingComment?: string // after the last main-line move (the plan)
  quickStart?: boolean // open to every student from the start; written as [Module]
  part?: LessonPart // the part of the course, a line when absent; written as [Part]
  promise?: string // what the student takes from the lesson; written as [Promise]
  next?: LessonNextTags // what to do once the line is over; written as [Next], [NextReply] and [NextElse]
  language?: string // course language ("en", "es"); written as [Language] when not Portuguese
}

// Writes chapters as one multi-game PGN, the format Lichess imports as a study (one game
// per chapter) and the app's importer reads back.
export function writePgn(chapters: ChapterOutput[]): string {
  return chapters.map(writeChapter).join('\n\n') + '\n'
}

function writeChapter(chapter: ChapterOutput): string {
  const headers: [string, string][] = [
    ['Event', chapter.title],
    ['Site', '?'],
    ['Result', '*'],
    ['ChapterName', chapter.title],
    ...(chapter.studyName ? ([['StudyName', chapter.studyName]] as [string, string][]) : []),
    ['Orientation', chapter.studentColor === 'w' ? 'white' : 'black'],
    ['Annotator', 'Chess Openings (rascunho gerado por IA; revisar)'],
  ]
  // The app's importer reads it (pt when absent) to know the course language.
  if (chapter.language && chapter.language !== 'pt') headers.push(['Language', chapter.language])
  if (chapter.quickStart) headers.push(['Module', 'quick-start'])
  if (chapter.part) headers.push(['Part', writeLessonPart(chapter.part)])
  if (chapter.promise) headers.push(['Promise', chapter.promise])
  const { next, reply, otherwise } = chapter.next ?? {}
  if (next) headers.push(['Next', next])
  if (reply) headers.push(['NextReply', reply])
  if (otherwise) headers.push(['NextElse', otherwise])
  if (chapter.initialFen !== STARTING_FEN) headers.push(['SetUp', '1'], ['FEN', chapter.initialFen])

  const tokens: string[] = []
  if (chapter.preComment) tokens.push(comment(chapter.preComment))
  if (chapter.roots.length > 0) tokens.push(...writeSequence(chapter.roots, true, chapter.notes, chapter.trailingComment))
  else if (chapter.trailingComment) tokens.push(comment(chapter.trailingComment))
  tokens.push('*')

  return `${headers.map(([k, v]) => `[${k} "${v.replace(/"/g, "'")}"]`).join('\n')}\n\n${wrap(tokens.join(' '))}`
}

// The trailing comment goes right after the last main-line move, before its variations:
// @mliebelt/pgn-parser (used by the app's importer) reads a comment after a closing
// parenthesis at the end of a game as the start of a new, empty game.
function writeSequence(siblings: LineNode[], forceNumber: boolean, notes: Map<string, NoteOutput>, trailingComment?: string): string[] {
  const [main, ...variations] = siblings
  const tokens = [moveText(main, forceNumber)]
  const note = notes.get(main.id)
  const hasNote = Boolean(note && noteComment(note) !== '{}')
  if (hasNote) tokens.push(noteComment(note!))
  const isLast = main.children.length === 0
  if (isLast && trailingComment) tokens.push(comment(trailingComment))
  const hasComment = hasNote || (isLast && Boolean(trailingComment))

  for (const variation of variations) {
    tokens.push(`(${writeSequence([variation], true, notes).join(' ')})`)
  }

  if (main.children.length > 0) {
    // After a comment or a variation, a Black move needs its number again ("5... Nf6").
    tokens.push(...writeSequence(main.children, hasComment || variations.length > 0, notes, trailingComment))
  }
  return tokens
}

function moveText(node: LineNode, forceNumber: boolean): string {
  if (node.color === 'w') return `${node.moveNumber}. ${node.san}`
  return forceNumber ? `${node.moveNumber}... ${node.san}` : node.san
}

function noteComment(note: NoteOutput): string {
  const parts = [clean(note.text)]
  if (note.arrows.length > 0) parts.push(`[%cal ${note.arrows.join(',')}]`)
  if (note.highlights.length > 0) parts.push(`[%csl ${note.highlights.join(',')}]`)
  if (note.alternatives) parts.push(writeAlternativeTags(note.alternatives))
  if (typeof note.share === 'number') parts.push(writeShareTag(note.share))
  return `{${parts.filter(Boolean).join(' ')}}`
}

function comment(text: string): string {
  return `{${clean(text)}}`
}

// Braces would end the comment early; PGN has no escape for them.
function clean(text: string): string {
  return text.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()
}

// PGN readers accept long lines, but 100 columns keeps the file readable in a diff.
function wrap(text: string, width = 100): string {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line)
      line = word
    } else {
      line = line ? `${line} ${word}` : word
    }
  }
  if (line) lines.push(line)
  return lines.join('\n')
}
