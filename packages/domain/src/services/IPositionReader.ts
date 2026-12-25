import type {
  AssistantArrow,
  AssistantFacts,
  AssistantGame,
  AssistantLine,
  EngineNote,
  FoundExcerpt,
  MentionedMove,
  PopularMove,
  Side,
} from '../entities/CourseAssistant'
import type { Language } from '../entities/Language'

export interface PositionQuestion {
  question: string
  game: AssistantGame
  student: Side
  language: Language
}

export interface GatheredMaterial extends PositionQuestion {
  mentioned: MentionedMove[]
  illegal: string[]
  // By board (see boardKey), best line first.
  notes: ReadonlyMap<string, EngineNote[]>
  // A line of the question's position from the student's browser, for when nobody measured it.
  quick: EngineNote | null
  popular: PopularMove[]
  excerpts: FoundExcerpt[]
}

// Everything of the assistant that needs the rules of chess.
export interface IPositionReader {
  // Null when a move is not possible: nothing that comes from the browser is taken on trust.
  replay(startFen: string | null, moves: readonly string[]): AssistantGame | null
  // The moves the student wrote, each with the board where it is legal.
  mentioned(question: PositionQuestion): { moves: MentionedMove[]; illegal: string[] }
  // The boards whose engine notes the answer needs.
  boardsToMeasure(game: AssistantGame, moves: readonly MentionedMove[]): string[]
  facts(material: GatheredMaterial): AssistantFacts
  // Null when the move is not possible on the question's board: a wrong arrow is worse than none.
  arrow(san: string, facts: AssistantFacts, answer: string): AssistantArrow | null
  // A line that starts on the question's board, with `firstMove` when given.
  line(facts: AssistantFacts, firstMove?: string): AssistantLine | null
  // "5.b3 Nc6 6.O-O"
  numbered(fen: string, moves: readonly string[]): string
}
