// Fewer answers than this and the style is a guess: two or three picks decide it.
export const PROVISIONAL_BELOW = 6

export interface QuizTally {
  answered: number
  skipped: number
  // The result rests on too few answers and there are skipped questions that could settle it.
  provisional: boolean
}

// The result speaks of the answers given: "2 de 4", never "2 de 12" when 8 were skipped.
export function quizTally(answered: number, total: number): QuizTally {
  const skipped = total - answered
  return { answered, skipped, provisional: skipped > 0 && answered < PROVISIONAL_BELOW }
}

type Answers = Readonly<Record<string, string>>

// The first skipped question, where "answer the skipped ones" starts; null when there is none.
export function firstSkipped(answers: Answers, ids: readonly string[]): number | null {
  const index = ids.findIndex((id) => answers[id] === undefined)
  return index === -1 ? null : index
}

// The question after `index`: the next one on the first pass; the next skipped one when the
// student came back for those. Null means the quiz is over.
export function nextQuestion(index: number, answers: Answers, ids: readonly string[], onlySkipped: boolean): number | null {
  for (let i = index + 1; i < ids.length; i++) {
    if (!onlySkipped || answers[ids[i]] === undefined) return i
  }
  return null
}
