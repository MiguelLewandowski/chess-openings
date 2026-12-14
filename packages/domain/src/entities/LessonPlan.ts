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
