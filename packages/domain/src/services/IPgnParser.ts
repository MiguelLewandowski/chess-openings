import type { Challenge } from '../entities/Challenge'
import type { Language } from '../entities/Language'
import type { LessonNext } from '../entities/LessonNext'
import type { LessonPart } from '../entities/LessonPart'
import type { MoveAlternatives } from '../entities/MoveAlternatives'
import type { MoveSource } from '../entities/MoveSource'

export interface VisualMarkers {
  arrows: string[]
  circles: string[]
}

export interface ParsedNode {
  id: string
  san: string
  fen: string
  player: 'WHITE' | 'BLACK'
  originalComment: string
  visualMarkers: VisualMarkers | null
  // The other moves of the position, when the study carries them.
  alternatives?: MoveAlternatives | null
  // How often the move is played in its position, when the study says it (see MoveShare).
  share?: number | null
  // Where the teacher explains the move, when the study says it.
  source?: MoveSource | null
  children: ParsedNode[]
  isMainLine: boolean
  pieceMoved: string
  capturedPiece?: string
  isCheck: boolean
}

export interface ParsedChapter {
  title: string
  // Study name, when the PGN carries it (Lichess exports do).
  studyName?: string
  // The course language from the PGN's [Language] header, when it has one the app knows.
  language?: Language
  // [LessonKey]: the lesson's identity, written by the export of a published course.
  sourceKey?: string
  // [Module "quick-start"]: the lesson is open to every student from the start.
  quickStart?: boolean
  // [Part]: see LessonPart.
  part?: LessonPart
  // [Promise]: see LessonPromise. Null when the tag is there and empty.
  promise?: string | null
  // [Next]: see LessonNext. Null when the tag is there and empty.
  next?: LessonNext | null
  // [Takeaway]: the sentence at the end of a lesson that is played once, on its first chapter.
  takeaway?: string
  // The side the student plays: the chapter's board orientation on Lichess.
  studentColor: 'WHITE' | 'BLACK'
  // Comment before the first move; for a card, the question shown to the student.
  intro: string
  initialFen: string
  rootNodes: ParsedNode[]
  // [Challenge]: one of the challenges of its lesson, checked and with its right answers.
  challenge?: Challenge
}

// The file has something the app cannot play: a position or a move against the rules, a challenge
// without an answer. Each problem says its chapter, in the author's language; nothing is imported.
export class StudyFileError extends Error {
  constructor(readonly problems: string[]) {
    super(`O arquivo tem ${problems.length} problema(s); nada foi importado:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  }
}

export interface IPgnParser {
  parseStudy(pgnString: string): ParsedChapter[]
}
