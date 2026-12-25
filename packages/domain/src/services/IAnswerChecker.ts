import type { AnswerProblem, AssistantDraft, AssistantFacts } from '../entities/CourseAssistant'
import type { Language } from '../entities/Language'

export interface AnswerRules {
  language: Language
  // The teacher's names: the assistant never says them.
  names: string[]
}

// The gate between the model and the student. Empty: the draft may be shown.
export interface IAnswerChecker {
  check(draft: AssistantDraft, facts: AssistantFacts, rules: AnswerRules): AnswerProblem[]
}
