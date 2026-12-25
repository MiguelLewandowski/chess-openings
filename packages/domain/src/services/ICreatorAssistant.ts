import type { AnswerProblem, AssistantDraft } from '../entities/CourseAssistant'
import type { Language } from '../entities/Language'

export interface AssistantAssignment {
  // Which text of instructions to write under: a new one never changes an old course by surprise.
  instructionsVersion: string
  // The language of the screen. The facts are in Portuguese whatever it is.
  language: Language
  // Position, moves, question and class excerpts. Never who is asking.
  facts: string
  // Present on the second try: what was written and why it was held.
  revision?: { draft: AssistantDraft; problems: AnswerProblem[] }
  timeoutMs: number
}

export interface WrittenDraft {
  // Null: the model declined, was cut or broke the format. It is still paid for.
  draft: AssistantDraft | null
  costMicros: number
}

// Only writes. It knows nothing about chess, limits or the student.
export interface ICreatorAssistant {
  // Throws when the model does not answer in time.
  write(assignment: AssistantAssignment): Promise<WrittenDraft>
}
