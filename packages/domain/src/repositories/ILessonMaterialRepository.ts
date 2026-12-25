import type { EngineNote, FoundExcerpt, PopularMove } from '../entities/CourseAssistant'

export interface PositionNotes {
  notes: Map<string, EngineNote[]>
  // What students play in the question's position.
  popular: PopularMove[]
}

export interface ExcerptQuestion {
  course: string
  question: string
  fen: string
}

// What the course already knows: the engine's notes and the teacher's classes.
export interface ILessonMaterialRepository {
  // Notes of the boards; a board nobody measured is left out.
  positionNotes(lessonId: string, fen: string, boards: readonly string[]): Promise<PositionNotes>
  // Two searches: the board and the words together, and the words alone.
  findExcerpts(question: ExcerptQuestion): Promise<{ byBoard: FoundExcerpt[]; byWords: FoundExcerpt[] }>
}
