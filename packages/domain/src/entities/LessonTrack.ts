import type { LessonSummary, LessonTrack, TrackBranch } from '../read-models/opening.read-model'

// The unlock rule of the trail: the quick start is open to everyone, and so is the first lesson
// of every branch; inside a branch each lesson opens the next. A lesson stays open once the one before it is done, even if an
// earlier one is not (a student who skipped ahead keeps what they reached).
export function lessonTrack(lessons: LessonSummary[], completedLessonIds: Iterable<string>): LessonTrack {
  const completed = new Set(completedLessonIds)
  const branches: TrackBranch[] = []
  const byBranch = new Map<string | null, TrackBranch>()

  for (const lesson of [...lessons].sort((a, b) => a.order - b.order)) {
    let branch = byBranch.get(lesson.branch)
    if (!branch) {
      branch = { branch: lesson.branch, lessons: [] }
      byBranch.set(lesson.branch, branch)
      branches.push(branch)
    }
    const previous = branch.lessons[branch.lessons.length - 1]
    const state = completed.has(lesson.id) ? 'DONE' : lesson.quickStart || !previous || completed.has(previous.id) ? 'OPEN' : 'LOCKED'
    branch.lessons.push({ ...lesson, state })
  }

  // The quick start comes first, in the course order; then branch by branch.
  const pending = branches.flatMap((b) => b.lessons).filter((l) => l.state !== 'DONE')
  const next = pending.filter((l) => l.quickStart).sort((a, b) => a.order - b.order)[0] ?? pending[0]
  return { branches, nextLessonId: next?.id ?? null }
}

// The end of a lesson's "next lesson": inside the quick start, its next lesson; otherwise the
// lesson after the one just finished inside its branch, in the course order; once the branch is over, the lesson after it in the course order, whatever
// its branch. Never an earlier one: lessons left pending before wait in the course and in the
// reviews. None after the last lesson of the course (its end). Lessons without a branch (null)
// form a single branch.
export function nextLessonAfter(lessons: LessonSummary[], currentId: string): LessonSummary | undefined {
  const current = lessons.find((lesson) => lesson.id === currentId)
  if (!current) return undefined

  const later = lessons.filter((lesson) => lesson.order > current.order).sort((a, b) => a.order - b.order)
  const quickStart = current.quickStart ? later.find((lesson) => lesson.quickStart) : undefined
  return quickStart ?? later.find((lesson) => lesson.branch === current.branch) ?? later[0]
}
