// The plan of a lesson: lesson-author closes the theory with a comment ending in "Plano: ..."
// ("Plan:" in English and Spanish), what to do once the line is over. The course page keeps it
// as the student's note of a completed lesson.

const PLAN_LABEL = /(?:^|\s)(?:Plano|Plan):\s*/g

export function lessonPlanOf(comment: string | null | undefined): string | null {
  if (!comment) return null
  let start = -1
  for (const match of comment.matchAll(PLAN_LABEL)) start = match.index + match[0].length
  if (start < 0) return null
  const plan = comment.slice(start).replace(/\s+/g, ' ').trim()
  return plan === '' ? null : plan
}

// A sentence ends at a mark followed by a capital letter. The dot of a move number ("after
// 6. Bf4") and the dots of a Black move ("...Cc6") end nothing; the one after a square ("d4.") does.
const SENTENCE_END = /(?<!(?:^|[\s(])\d+|\.)[.!?](?=\s+\p{Lu})/u

export function firstSentence(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  const end = clean.search(SENTENCE_END)
  return end < 0 ? clean : clean.slice(0, end + 1)
}
