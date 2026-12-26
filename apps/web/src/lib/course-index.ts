import { LESSON_PARTS, type BranchReplies, type LessonNote, type LessonPart, type TrackBranch, type TrackLesson } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { lessonTitleParts } from './lesson-title'
import { reviewHref } from './today-plan'

// The course page as a notebook's index: the lessons under the number they have everywhere (the
// board of pawns, the dashboard, the lesson itself), grouped by the
// branch the API sends, each titled by what sets it apart from its neighbours; the one main
// action; and the plans of the completed lessons, as the student's notes.

// ─── Moves ───────────────────────────────────────────────────────────────────

export interface Ply {
  number: number
  side: 'white' | 'black'
  san: string
}

const NUMBERED = /^(\d+)(\.\.\.|\.)(\S+)$/
// A bare move: castling, or a SAN with a square (any letters for the piece: the course writes
// "Cf6", "Nf6" or "Ad3"), possibly with ?, !, +, #.
const BARE = /^(O-O(-O)?|[A-Za-z]?[a-h]?[1-8]?x?[a-h][1-8](=[A-Za-z])?)[+#?!]*$/

// "2...Cf6 3.d3 Bc5" into plies; null when the text is not moves only.
export function parsePlies(text: string): Ply[] | null {
  const tokens = text.trim().split(/\s+/)
  if (tokens.length === 0 || tokens[0] === '') return null
  const plies: Ply[] = []
  for (const token of tokens) {
    const numbered = NUMBERED.exec(token)
    if (numbered && BARE.test(numbered[3])) {
      plies.push({ number: Number(numbered[1]), side: numbered[2] === '...' ? 'black' : 'white', san: numbered[3] })
      continue
    }
    const last = plies[plies.length - 1]
    if (!last || !BARE.test(token)) return null
    plies.push(last.side === 'white' ? { number: last.number, side: 'black', san: token } : { number: last.number + 1, side: 'white', san: token })
  }
  return plies
}

// Numbered the way a book writes a line: "3...Cf6 4.Cf3 Bc5".
export function writePlies(plies: Ply[]): string {
  return plies
    .map((ply, index) => (ply.side === 'white' ? `${ply.number}.${ply.san}` : index === 0 ? `${ply.number}...${ply.san}` : ply.san))
    .join(' ')
}

const samePly = (a: Ply, b: Ply) => a.number === b.number && a.side === b.side && a.san === b.san

function commonLength(lines: Ply[][]): number {
  if (lines.length === 0) return 0
  let length = 0
  while (lines.every((line) => line[length] && samePly(line[length], lines[0][length]))) length++
  return length
}

// The trunk the lines share and what is left of each, renumbered. Every line keeps at least one
// move, so a line that is the trunk itself still has a title.
export function distinctMoves(lines: string[]): { trunk: string | null; rest: string[] } {
  const parsed = lines.map(parsePlies)
  if (parsed.some((p) => p === null) || parsed.length < 2) return { trunk: null, rest: lines }
  const plies = parsed as Ply[][]
  const cut = Math.min(commonLength(plies), ...plies.map((p) => p.length - 1))
  return { trunk: cut > 0 ? writePlies(plies[0].slice(0, cut)) : null, rest: plies.map((p) => writePlies(p.slice(cut))) }
}

// ─── Index ───────────────────────────────────────────────────────────────────

// done · current: the lesson the API suggests · open: can be studied, not the suggested one ·
// locked: the lesson before it in the branch is not done · paywalled: past the free sample.
export type RowState = 'done' | 'current' | 'open' | 'locked' | 'paywalled'

export interface IndexRow {
  id: string
  number: number
  title: string
  // The title is a line of moves (rendered as notation), not a name.
  titleIsMoves: boolean
  // The lesson named out of the index (the main button): the title, with what the index says
  // around it (the branch's name, or the whole line).
  label: string
  // Beside a title made of moves, the name it repeats with other lessons; null for the rest.
  moves: string | null
  trap: boolean
  state: RowState
  // The lesson that opens this one, when it is locked.
  opensAfter: number | null
  // The first of its chapter that is locked, or past the free sample: the one that says why.
  firstShut: boolean
  // When a finished lesson comes back ("volta em 16 dias"); null when it does not.
  back: string | null
  // What an opening is: offered to who is starting out, never the suggested one.
  optional: boolean
}

export interface IndexGroup {
  part: LessonPart
  // The opponent's reply that opens the branch ("2...Cf6"); null for a course without branches.
  branch: string | null
  // How often it is played, in percent of the games; undefined when nobody measured it.
  percent: number | undefined
  // A name every titled lesson of the branch would repeat ("Defesa Berlinense").
  name: string | null
  done: number
  total: number
  rows: IndexRow[]
}

export interface IndexInput {
  branches: TrackBranch[]
  nextLessonId: string | null
  paywalled: Set<string>
  openingName: string
  tutorial: boolean
  replies: BranchReplies
  // The day a finished lesson comes back, in the words of the page.
  back?: (lessonId: string) => string | null
  // A draft: its author reads the lessons in any order.
  allOpen?: boolean
}

function stateOf(lesson: TrackLesson, nextLessonId: string | null, paywalled: Set<string>, allOpen: boolean): RowState {
  if (paywalled.has(lesson.id)) return 'paywalled'
  if (lesson.state === 'DONE') return 'done'
  if (lesson.state === 'LOCKED' && !allOpen) return 'locked'
  return lesson.id === nextLessonId ? 'current' : 'open'
}

const isMoves = (text: string) => parsePlies(text) !== null

export function courseIndex({ branches, nextLessonId, paywalled, openingName, tutorial, replies, back, allOpen = false }: IndexInput): IndexGroup[] {
  return branches.map((branch) => {
    const lessons = branch.lessons.map((lesson) => {
      const parts = lessonTitleParts(lesson.title, openingName)
      // A title made of moves only has its moves as its name.
      const nameIsMoves = isMoves(parts.name)
      return { lesson, parts, nameIsMoves, line: parts.moves ?? (nameIsMoves ? parts.name : null) }
    })

    // Names that repeat inside the branch say nothing about a lesson: count them.
    const counts = new Map<string, number>()
    for (const { parts, nameIsMoves } of lessons) if (!nameIsMoves) counts.set(parts.name, (counts.get(parts.name) ?? 0) + 1)
    const repeated = [...counts].filter(([, count]) => count > 1).map(([name]) => name)
    const heading = repeated.length === 1 ? repeated[0] : null

    // Lessons titled by their moves: those without a name and those whose name repeats.
    const byMoves = lessons.filter(({ parts, nameIsMoves, line }) => line && (nameIsMoves || repeated.includes(parts.name)) && !tutorial)
    const titles = new Map<string, string>()
    const sets = [byMoves.filter((l) => l.nameIsMoves), ...repeated.map((name) => byMoves.filter((l) => !l.nameIsMoves && l.parts.name === name))]
    for (const set of sets) {
      const { rest } = distinctMoves(set.map((l) => l.line as string))
      set.forEach((l, i) => titles.set(l.lesson.id, rest[i]))
    }

    const firstPaywalled = branch.lessons.findIndex((lesson) => paywalled.has(lesson.id))
    const firstLocked = branch.lessons.findIndex((lesson) => lesson.state === 'LOCKED' && !paywalled.has(lesson.id))
    const rows = lessons.map(({ lesson, parts, nameIsMoves, line }, i): IndexRow => {
      const byMove = titles.get(lesson.id)
      const label = !byMove ? parts.name : nameIsMoves ? (line ?? byMove) : `${parts.name}, ${byMove}`
      // A repeated name other than the heading stays visible, under the moves.
      const otherName = byMove && !isMoves(parts.name) && parts.name !== heading ? parts.name : null
      const state = stateOf(lesson, nextLessonId, paywalled, allOpen)
      return {
        id: lesson.id,
        number: lesson.order,
        title: byMove ?? parts.name,
        titleIsMoves: Boolean(byMove),
        label,
        moves: otherName,
        trap: !tutorial && parts.kind === 'trap',
        state,
        opensAfter: state === 'locked' ? (branch.lessons[i - 1]?.order ?? null) : null,
        firstShut: i === firstLocked || i === firstPaywalled,
        back: state === 'done' ? (back?.(lesson.id) ?? null) : null,
        optional: lesson.optional ?? false,
      }
    })

    return {
      part: branch.part,
      branch: branch.branch,
      percent: branch.branch ? replies[branch.branch] : undefined,
      name: heading,
      done: branch.lessons.filter((l) => l.state === 'DONE').length,
      total: branch.lessons.length,
      rows,
    }
  })
}

// The groups by the part of the course they belong to, in the order of the parts. A course with only one
// has none to name.
export function indexParts(groups: IndexGroup[]): { part: LessonPart; groups: IndexGroup[] }[] | null {
  const parts = LESSON_PARTS.map((part) => ({ part, groups: groups.filter((group) => group.part === part) })).filter((p) => p.groups.length > 0)
  return parts.length > 1 ? parts : null
}

// The course goes on after its lines, all the way to the endgames and the games: its page says so.
export const teachesWholeOpening = (groups: IndexGroup[]): boolean =>
  (['MIDDLEGAME', 'ENDGAMES', 'GAMES'] as const).every((part) => groups.some((group) => group.part === part))

// ─── Main action ─────────────────────────────────────────────────────────────

export type CourseAction =
  // Due reviews of this course come first: what is slipping now beats piling up new lessons.
  | { kind: 'review'; count: number; href: string; next: IndexRow | null }
  | { kind: 'start'; row: IndexRow }
  | { kind: 'continue'; row: IndexRow }
  // The next lesson is past the free sample.
  | { kind: 'unlock'; row: IndexRow }
  | { kind: 'finished' }

// The lesson to go on with: the API's suggestion, or else the first one that can be opened.
function nextRow(rows: IndexRow[]): IndexRow | null {
  return rows.find((r) => r.state === 'current') ?? rows.find((r) => r.state === 'open') ?? rows.find((r) => r.state === 'paywalled') ?? null
}

// The reviews of one course that are due: how many, and where the first one opens (the API sends
// them oldest first). Null when it has none.
export function courseReviews(lessonIds: Iterable<string>, due: DueReview[]): { count: number; href: string } | null {
  const ids = new Set(lessonIds)
  const mine = due.filter((review) => ids.has(review.exercise.lesson.id))
  return mine.length > 0 ? { count: mine.length, href: reviewHref(mine[0]) } : null
}

export function courseAction(groups: IndexGroup[], due: DueReview[]): CourseAction {
  // What an opening is, and the rest of the start once the student is past it, are in the contents for
  // whoever wants them: nothing sends anyone there.
  const furthest = Math.max(...groups.flatMap((g) => g.rows).filter((r) => r.state === 'done').map((r) => r.number))
  const rows = groups.flatMap((g) => (g.part === 'START' ? g.rows.filter((r) => r.state !== 'open' || (!r.optional && r.number > furthest)) : g.rows))
  const reviews = courseReviews(rows.map((r) => r.id), due)
  const next = nextRow(rows)
  if (reviews) return { kind: 'review', ...reviews, next: next?.state === 'paywalled' ? null : next }
  if (!next) return { kind: 'finished' }
  if (next.state === 'paywalled') return { kind: 'unlock', row: next }
  return rows.some((r) => r.state === 'done') ? { kind: 'continue', row: next } : { kind: 'start', row: next }
}

// ─── Notes ───────────────────────────────────────────────────────────────────

export interface NotebookNote {
  note: LessonNote
  row: IndexRow
  // Taped with its board (the position where the plan applies).
  board: boolean
}

const IN_SIGHT = 1
const BOARDS = 2

// The furthest lesson first (the freshest in the student's head), alone in sight beside the index;
// the rest behind a "see all"; the first two carry their board.
export function notebookNotes(notes: LessonNote[], groups: IndexGroup[]): { shown: NotebookNote[]; more: NotebookNote[] } {
  const rows = new Map(groups.flatMap((g) => g.rows).map((r) => [r.id, r]))
  const all = notes
    .flatMap((note) => {
      const row = rows.get(note.lessonId)
      return row ? [{ note, row }] : []
    })
    .sort((a, b) => b.row.number - a.row.number)
    .map((entry, index) => ({ ...entry, board: index < BOARDS }))
  return { shown: all.slice(0, IN_SIGHT), more: all.slice(IN_SIGHT) }
}
