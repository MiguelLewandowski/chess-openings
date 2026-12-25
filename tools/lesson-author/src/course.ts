import { DEFAULT_LESSON_PART, groupLessons, positionKey, type CardKind, type LessonPart } from '@chess-openings/domain'
import { STARTING_FEN, type Chapter, type Color, type LineNode } from './chess/types'
import type { Repertoire } from './pgn/lines'
import { allNodes, mainline, readChapters } from './pgn/read'

// A finished course (the PGN the app imports) as the measuring tools see it.

export interface CourseCard {
  kind: CardKind
  title: string
  chapter: Chapter
}

export interface CourseLesson {
  number: number
  title: string
  part: LessonPart
  chapter: Chapter
  cards: CourseCard[]
  practice?: Chapter
  // The lesson is a series of this many challenges, and its chapter has no line.
  challenges?: number
}

export interface Course {
  name: string
  student: Color
  lessons: CourseLesson[]
}

export function readCourse(pgn: string): Course {
  const lessons = groupLessons(readChapters(pgn)).map(({ lesson, cards, practice, challenges }, i) => ({
    number: i + 1,
    title: lesson.title,
    part: lesson.part ?? DEFAULT_LESSON_PART,
    // The moves written in a challenge are its answers, not a line of the course.
    chapter: challenges ? { ...lesson, roots: [] } : lesson,
    cards: cards.map(({ chapter, kind, title }) => ({ chapter, kind, title })),
    practice,
    challenges: challenges?.length,
  }))
  if (lessons.length === 0) throw new Error('nenhuma lição encontrada no PGN')
  // A challenge may be asked from the other side: a line says which one the course is for.
  const { studentColor } = (lessons.find((l) => isLine(l) && !l.challenges) ?? lessons[0]).chapter
  return { name: lessons[0].chapter.studyName ?? lessons[0].title, student: studentColor, lessons }
}

// The lines are the student's book. The other parts teach ideas and are played once.
export const isLine = ({ part }: Pick<CourseLesson, 'part'>): boolean => part === 'LINES'

// A repertoire (.txt) before it becomes lessons: every chapter is a lesson without cards.
export function repertoireCourse({ studyName, chapters }: Pick<Repertoire, 'studyName' | 'chapters'>): Course {
  return {
    name: studyName ?? chapters[0].title,
    student: chapters[0].studentColor,
    lessons: chapters.map((chapter, i) => ({ number: i + 1, title: chapter.title, part: DEFAULT_LESSON_PART, chapter, cards: [] })),
  }
}

// One of the student's moves somewhere in the course. `graded`: the app asks for it (the
// practice of the lesson's line, a card); a variation is only shown.
export interface StudentMove {
  node: LineNode
  lesson: number
  part: LessonPart
  where: string
  graded: boolean
  kind: 'line' | 'variation' | CardKind
}

// The practice when it is an exercise of its own (endgames, the basics), not the lesson's line again.
export function practiceMoves(course: Course): StudentMove[] {
  return course.lessons.flatMap(({ number, part, practice }) =>
    allNodes(practice?.roots ?? [])
      .filter((n) => n.color === practice!.studentColor)
      .map((node): StudentMove => ({ node, lesson: number, part, where: `lição ${number}, prática`, graded: true, kind: 'line' })),
  )
}

export function studentMoves(course: Course): StudentMove[] {
  return course.lessons.flatMap((lesson) => {
    const own = (chapter: Chapter) => allNodes(chapter.roots).filter((n) => n.color === course.student)
    const main = new Set(mainline(lesson.chapter).map((n) => n.id))
    const where = `lição ${lesson.number}`
    const { number, part } = lesson
    return [
      ...own(lesson.chapter).map((node): StudentMove => {
        const onMain = main.has(node.id)
        return { node, lesson: number, part, where, graded: onMain && !lesson.practice && isLine(lesson), kind: onMain ? 'line' : 'variation' }
      }),
      ...lesson.cards.flatMap((card) =>
        own(card.chapter).map((node): StudentMove => ({ node, lesson: number, part, where: `${where}, cartão "${card.title}"`, graded: true, kind: card.kind })),
      ),
    ]
  })
}

// The student's answer in each position (by position, whatever the move order). `written` is
// everything the lines have; `trained` is only what the app asks for. When a course answers one
// position in two ways, the most repeated answer counts (the audit reports the contradiction).
export function bookOf(course: Course, which: 'written' | 'trained', lessons = Infinity): Map<string, string> {
  const answers = new Map<string, Map<string, number>>()
  for (const { node, lesson, part, graded } of studentMoves(course)) {
    if (!isLine({ part }) || lesson > lessons || (which === 'trained' && !graded)) continue
    const key = positionKey(node.fenBefore)
    const sans = answers.get(key) ?? new Map<string, number>()
    answers.set(key, sans.set(node.san, (sans.get(node.san) ?? 0) + 1))
  }
  return new Map([...answers].map(([key, sans]) => [key, [...sans].reduce((best, s) => (s[1] > best[1] ? s : best))[0]]))
}

// The moves every line shares, up to the student's last one: where the opening starts (a
// single lesson shares everything with itself, so it starts at the student's first move). Null
// for a course that does not start from the initial position (endgames).
export function openingMoves(course: Course): LineNode[] | null {
  const lessons = course.lessons.filter((l) => isLine(l) && !l.challenges)
  const lines = lessons.map((l) => mainline(l.chapter))
  if (lessons.length === 0 || lessons.some((l) => l.chapter.initialFen !== STARTING_FEN)) return null
  const [first] = lines
  if (lines.length === 1) return first.slice(0, first.findIndex((n) => n.color === course.student) + 1)
  let length = 0
  while (first[length] && lines.every((line) => line[length]?.san === first[length].san)) length++
  while (length > 0 && first[length - 1].color !== course.student) length--
  return length > 0 ? first.slice(0, length) : null
}

export interface Contradiction {
  fen: string
  asked: StudentMove
  taught: StudentMove
}

// The same position with two answers. Worth stopping for when the app asks for one of them and
// would mark the other, taught somewhere else, as a mistake.
export function contradictions(course: Course, moves: StudentMove[] = studentMoves(course)): Contradiction[] {
  const byPosition = new Map<string, StudentMove[]>()
  for (const move of moves) {
    const key = positionKey(move.node.fenBefore)
    byPosition.set(key, [...(byPosition.get(key) ?? []), move])
  }
  const found: Contradiction[] = []
  for (const moves of byPosition.values()) {
    const seen = new Set<string>()
    for (const asked of moves.filter((m) => m.graded)) {
      for (const taught of moves) {
        if (taught.node.san === asked.node.san) continue
        if (asked.node.alternatives?.also.some((a) => a.san === taught.node.san)) continue
        // Side by side in one exercise: a variation shown on purpose, or two accepted answers.
        if (taught.where === asked.where && taught.node.fenBefore === asked.node.fenBefore) continue
        const pair = [asked.node.san, taught.node.san].sort().join('|')
        if (seen.has(pair)) continue
        seen.add(pair)
        found.push({ fen: asked.node.fenBefore, asked, taught })
      }
    }
  }
  return found
}
