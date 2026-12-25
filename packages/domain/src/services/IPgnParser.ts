import type { Language } from '../entities/Language'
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
  // [Promise]: see LessonPromise. Null when the tag is there and empty.
  promise?: string | null
  // The side the student plays: the chapter's board orientation on Lichess.
  studentColor: 'WHITE' | 'BLACK'
  // Comment before the first move; for a card, the question shown to the student.
  intro: string
  initialFen: string
  rootNodes: ParsedNode[]
}

export interface IPgnParser {
  parseStudy(pgnString: string): ParsedChapter[]
}
