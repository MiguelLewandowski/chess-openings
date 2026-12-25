import type { LessonSummary, LessonTrack, TrackBranch } from '../read-models/opening.read-model'

const inOrder = (a: LessonSummary, b: LessonSummary) => a.order - b.order

// A course with a quick start is written as one story, each lesson leaning on the ones before it: it is
// read in the course order, and the branches only group it in the index. Without a quick start, a
// branch is read to its end before the next one.
const isStory = (lessons: LessonSummary[]) => lessons.some((lesson) => lesson.quickStart)

// The unlock rule of the trail: the quick start is open to everyone, and so is the first lesson
// of every branch; inside a branch each lesson opens the next. A lesson stays open once the one before it is done, even if an
// earlier one is not (a student who skipped ahead keeps what they reached).
export function lessonTrack(lessons: LessonSummary[], completedLessonIds: Iterable<string>): LessonTrack {
  const completed = new Set(completedLessonIds)
  const branches: TrackBranch[] = []
  const byBranch = new Map<string | null, TrackBranch>()

  for (const lesson of [...lessons].sort(inOrder)) {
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

  // The quick start comes first, in the course order; then the story goes on, or branch by branch.
  const pending = branches.flatMap((b) => b.lessons).filter((l) => l.state !== 'DONE')
  if (isStory(lessons)) pending.sort(inOrder)
  const next = pending.find((l) => l.quickStart) ?? pending[0]
  return { branches, nextLessonId: next?.id ?? null }
}

// The end of a lesson's "next lesson": inside the quick start, its next lesson; then the next one of
// the story, or, in a course without a quick start, the next one of its branch and, once the branch is
// over, the lesson after it in the course order. Never an earlier one: lessons left pending before
// wait in the course and in the reviews. None after the last lesson of the course (its end). Lessons
// without a branch (null) form a single branch.
export function nextLessonAfter(lessons: LessonSummary[], currentId: string): LessonSummary | undefined {
  const current = lessons.find((lesson) => lesson.id === currentId)
  if (!current) return undefined

  const later = lessons.filter((lesson) => lesson.order > current.order).sort(inOrder)
  const quickStart = current.quickStart ? later.find((lesson) => lesson.quickStart) : undefined
  const sameBranch = isStory(lessons) ? undefined : later.find((lesson) => lesson.branch === current.branch)
  return quickStart ?? sameBranch ?? later[0]
}
