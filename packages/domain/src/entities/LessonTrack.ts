import type { LessonSummary, LessonTrack, TrackBranch } from '../read-models/opening.read-model'
import { DEFAULT_LESSON_PART } from './LessonPart'

const inOrder = (a: LessonSummary, b: LessonSummary) => a.order - b.order
const partOf = (lesson: LessonSummary) => lesson.part ?? DEFAULT_LESSON_PART

// A course with a quick start is written as one story, each lesson leaning on the ones before it: it is
// read in the course order, and the branches only group it in the index. Without a quick start, a
// branch is read to its end before the next one.
const isStory = (lessons: LessonSummary[]) => lessons.some((lesson) => lesson.quickStart)

// The unlock rule of the trail: the quick start is open to everyone, and so is the first lesson
// of every branch; inside a branch each lesson opens the next. A lesson stays open once the one before
// it is done, even if an earlier one is not (a student who skipped ahead keeps what they reached). Only
// a line locks a line: the other parts of the course are always open.
export function lessonTrack(lessons: LessonSummary[], completedLessonIds: Iterable<string>): LessonTrack {
  const completed = new Set(completedLessonIds)
  const branches: TrackBranch[] = []
  const byBranch = new Map<string, TrackBranch>()

  for (const lesson of [...lessons].sort(inOrder)) {
    const part = partOf(lesson)
    const key = `${part}|${lesson.branch ?? ''}`
    let branch = byBranch.get(key)
    if (!branch) {
      branch = { part, branch: lesson.branch, lessons: [] }
      byBranch.set(key, branch)
      branches.push(branch)
    }
    const previous = branch.lessons[branch.lessons.length - 1]
    const open = part !== 'LINES' || lesson.quickStart || !previous || completed.has(previous.id)
    const state = completed.has(lesson.id) ? 'DONE' : open ? 'OPEN' : 'LOCKED'
    branch.lessons.push({ ...lesson, state })
  }

  // What an opening is comes first, unless the student went past it; then the quick start, in the course
  // order; then the story goes on, or branch by branch.
  const behind = new Set(leftBehind(lessons, completed))
  const isStart = (l: LessonSummary) => partOf(l) === 'START'
  const pending = branches.flatMap((b) => b.lessons).filter((l) => l.state !== 'DONE' && !behind.has(l.id))
  if (isStory(lessons)) pending.sort(inOrder)
  const next = pending.find(isStart) ?? pending.find((l) => l.quickStart) ?? pending[0]
  return { branches, nextLessonId: next?.id ?? null }
}

type PlacedLesson = Pick<LessonSummary, 'id' | 'order' | 'part'>

// What an opening is, for a student who is already past it: they skipped it, or it came to the course
// after they had started. It stays open in the contents, but it is no debt: nothing sends them there.
function leftBehind(lessons: PlacedLesson[], completed: ReadonlySet<string>): string[] {
  const furthest = Math.max(...lessons.filter((l) => completed.has(l.id)).map((l) => l.order))
  return lessons.filter((l) => l.part === 'START' && l.order < furthest && !completed.has(l.id)).map((l) => l.id)
}

// How many lessons the course has for this student: the total their progress is measured against.
export function courseLength(lessons: PlacedLesson[], completedLessonIds: Iterable<string>): number {
  return lessons.length - leftBehind(lessons, new Set(completedLessonIds)).length
}

// The end of a lesson's "next lesson": inside the quick start, its next lesson; then the next one of
// the story, or, in a course without a quick start, the next one of its branch and, once the branch is
// over, the lesson after it in the course order. Never an earlier one: lessons left pending before
// wait in the course and in the reviews. None after the last lesson of the course (its end). Lessons
// without a branch (null) form a single branch, one in each part of the course.
export function nextLessonAfter(lessons: LessonSummary[], currentId: string): LessonSummary | undefined {
  const current = lessons.find((lesson) => lesson.id === currentId)
  if (!current) return undefined

  const later = lessons.filter((lesson) => lesson.order > current.order).sort(inOrder)
  const quickStart = current.quickStart ? later.find((lesson) => lesson.quickStart) : undefined
  const sameBranch = isStory(lessons) ? undefined : later.find((lesson) => partOf(lesson) === partOf(current) && lesson.branch === current.branch)
  return quickStart ?? sameBranch ?? later[0]
}
