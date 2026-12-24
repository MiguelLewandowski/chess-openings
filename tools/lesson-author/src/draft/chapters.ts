import { positionKey } from '@chess-openings/domain'
import { formatLine, moveNumberOf, sideToMove } from '../chess/notation'
import { coverageOf, percent, type GameStats } from '../coverage'
import { formatCp } from '../sources/engine'
import type { Color } from '../chess/types'
import { labelOf, type DraftNode, type LineEnd } from './build'
import type { OpeningNames } from './names'

// Turns a repertoire tree into chapters (future lessons): splits it at the opponent's choices,
// takes each main line to where the student can play alone, and puts the lessons in the order
// that helps most.

export interface DraftLine {
  sans: string[]
  note: string | null // shown as a // comment above the line
  punishment: boolean // the line punishes an opponent mistake
  end: LineEnd | null // the main line only
}

export interface DraftChapter {
  title: string
  openingName: string | null
  // One of the first lessons, the ones that take the student through the first moves of almost
  // every game.
  quickStart: boolean
  reach: number
  mistake: boolean
  decisions: number // answers this lesson teaches that the ones before it do not
  lines: DraftLine[]
}

export interface ChapterPlan {
  lessons: number // how many to aim for
  student: Color
  names: OpeningNames
  players: string // "1200–1399"
  finish: (line: DraftNode[]) => Promise<LineEnd>
  stats: GameStats
}

// A lesson: the moves up to an opponent's choice, and the replies it answers there.
interface Group {
  path: DraftNode[]
  replies: DraftNode[]
}

interface Decision {
  key: string
  san: string
  value: number // reach × what players lose there: how much the course is worth here
}

interface Lesson extends Group {
  main: DraftNode[]
  end: LineEnd
  decisions: Decision[]
}

// Replies answered in a move or two are not a lesson each: they are taught together.
const SMALL_DECISIONS = 3
const MAX_TOGETHER = 10
const MIN_TRAP_REACH = 0.005
const QUICK_START_COVERAGE = 0.8
// Of what the whole course covers, where it does not get that far.
const QUICK_START_SHARE_OF_COURSE = 0.9

export async function planChapters(roots: DraftNode[], startLength: number, plan: ChapterPlan): Promise<DraftChapter[]> {
  const start = chainFromRoot(roots, startLength)
  let groups: Group[] = [{ path: start, replies: start[start.length - 1].children }]
  while (groups.length < plan.lessons) {
    const splits = groups
      .map((group) => ({ group, parts: divide(group) }))
      .filter(({ parts }) => parts.length > 1)
      .sort((a, b) => size(b.group.replies) - size(a.group.replies))
    if (splits.length === 0) break
    const [{ group, parts }] = splits
    groups = groups.flatMap((g) => (g === group ? parts : [g]))
  }

  const lessons: Lesson[] = []
  for (const group of groups) {
    const main = [...group.path, ...mainPath(group.replies)]
    const end = await plan.finish(main)
    lessons.push({ ...group, main, end, decisions: decisionsOf(group) })
  }

  const { ordered, quick } = await inOrder(lessons, start, plan)
  const taught = new Set<string>()
  return ordered.map((lesson, i) => {
    const fresh = lesson.decisions.filter((d) => !taught.has(d.key))
    fresh.forEach((d) => taught.add(d.key))
    return toChapter(lesson, { decisions: fresh.length, quickStart: i < quick, lessons: ordered, startLength, plan })
  })
}

// Splits at the first point where the opponent has several replies.
function divide({ path, replies }: Group): Group[] {
  if (replies.length === 0) return []
  if (replies.length === 1) {
    const [reply] = replies
    const ours = reply.children[0]
    return ours ? divide({ path: [...path, reply, ours], replies: ours.children }) : []
  }
  const alone = replies.filter((r) => size([r]) > SMALL_DECISIONS || (r.mistake !== null && r.reach >= MIN_TRAP_REACH))
  const packs: DraftNode[][] = []
  for (const reply of replies.filter((r) => !alone.includes(r))) {
    const last = packs[packs.length - 1]
    if (last && size([...last, reply]) <= MAX_TOGETHER) last.push(reply)
    else packs.push([reply])
  }
  return [...alone.map((r) => [r]), ...packs].map((together) => ({ path, replies: together }))
}

// Our answers under these moves.
function size(nodes: DraftNode[]): number {
  return nodes.reduce((sum, n) => sum + (n.origin && !n.joins ? 1 : 0) + size(n.children), 0)
}

function decisionsOf({ path, replies }: Group): Decision[] {
  const found = new Map<string, Decision>()
  const add = (n: DraftNode) => {
    if (n.origin) found.set(positionKey(n.fenBefore), { key: positionKey(n.fenBefore), san: n.san, value: n.reach * n.lossCp })
  }
  const visit = (n: DraftNode) => {
    add(n)
    n.children.forEach(visit)
  }
  // The path is a single line; under the replies, everything is the lesson's.
  path.forEach(add)
  replies.forEach(visit)
  return [...found.values()]
}

// First the quick start: the fewest lessons that carry the student through the opening's second
// decision in most games. Then the rest. In both, always the lesson that adds most to the ones
// before it.
async function inOrder(lessons: Lesson[], start: DraftNode[], { student, stats }: ChapterPlan): Promise<{ ordered: Lesson[]; quick: number }> {
  const startFen = start[start.length - 1].fenAfter
  const move = moveNumberOf(startFen) + (student === 'w' && sideToMove(startFen) === 'b' ? 2 : 1)
  const covered = async (some: Lesson[]) => {
    const book = new Map(some.flatMap((l) => l.decisions.map((d) => [d.key, d.san] as const)))
    return (await coverageOf(book, startFen, student, stats)).atMove.get(move) ?? 0
  }
  const goal = Math.min(QUICK_START_COVERAGE, QUICK_START_SHARE_OF_COURSE * (await covered(lessons)))

  const quick: Lesson[] = []
  let now = 0
  while (now < goal && quick.length < lessons.length) {
    let best: { lesson: Lesson; covered: number } | null = null
    for (const lesson of lessons.filter((l) => !quick.includes(l))) {
      const after = await covered([...quick, lesson])
      if (!best || after > best.covered || (after === best.covered && added(lesson, quick) > added(best.lesson, quick))) best = { lesson, covered: after }
    }
    quick.push(best!.lesson)
    now = best!.covered
  }
  const first = byValue(quick, [])
  return { ordered: [...first, ...byValue(lessons.filter((l) => !quick.includes(l)), first)], quick: quick.length }
}

function added(lesson: Lesson, before: Lesson[]): number {
  const taught = new Set(before.flatMap((l) => l.decisions.map((d) => d.key)))
  return lesson.decisions.reduce((sum, d) => sum + (taught.has(d.key) ? 0 : d.value), 0)
}

function byValue(lessons: Lesson[], before: Lesson[]): Lesson[] {
  const left = [...lessons]
  const ordered: Lesson[] = []
  while (left.length > 0) {
    const values = left.map((l) => added(l, [...before, ...ordered]))
    ordered.push(...left.splice(values.indexOf(Math.max(...values)), 1))
  }
  return ordered
}

function toChapter(
  lesson: Lesson,
  { decisions, quickStart, lessons, startLength, plan }: { decisions: number; quickStart: boolean; lessons: Lesson[]; startLength: number; plan: ChapterPlan },
): DraftChapter {
  const { path, replies, main, end } = lesson
  // Where a position met by another move order is taught.
  const homeOf = (key: string): string => {
    const at = lessons.findIndex((l) => l.replies.some((r) => teaches(r, key)) || l.main.some((n) => !n.joins && n.origin && positionKey(n.fenBefore) === key))
    return at === lessons.indexOf(lesson) ? 'daqui segue como em outra linha desta lição' : `daqui segue como na lição ${at + 1}`
  }
  const isMain = (line: DraftNode[]) => line.length === main.length && line.every((n, i) => n === main[i])
  const lines = replies
    .flatMap((reply) => leafPaths(reply))
    .map((rest) => [...path, ...rest])
    .sort((a, b) => Number(isMain(b)) - Number(isMain(a)) || last(b).reach - last(a).reach)
    .map((line): DraftLine => ({
      sans: line.map((n) => n.san),
      note: noteFor(line, plan.players, homeOf),
      punishment: line.some((n) => n.mistake !== null),
      end: isMain(line) ? end : null,
    }))

  const mistake = replies.length === 1 && replies[0].mistake !== null
  const defining = path.slice(startLength)
  const before = defining.length > 0 ? `${formatLine(defining[0].fenBefore, defining.map((n) => n.san))} ` : ''
  const together = replies.length > 1 && replies.length < path[path.length - 1].children.length
  const base =
    replies.length === 1
      ? formatLine((defining[0] ?? replies[0]).fenBefore, [...defining, replies[0]].map((n) => n.san))
      : together
        ? `${before}${listOf(replies.map(labelOf))}`
        : before.trim() || 'Linha principal'
  const openingName = plan.names.deepest(main.map((n) => n.san))
  return {
    title: `${mistake ? 'Armadilha: ' : ''}${base}${mistake ? '?' : ''}${openingName ? ` — ${openingName}` : ''}`,
    openingName,
    quickStart,
    reach: replies.reduce((sum, r) => sum + r.reach, 0),
    mistake,
    decisions,
    lines,
  }
}

const listOf = (items: string[]): string => `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`

const teaches = (n: DraftNode, key: string): boolean => (n.origin !== null && !n.joins && positionKey(n.fenBefore) === key) || n.children.some((c) => teaches(c, key))

// Tactical choices below this are noise (a tenth of a pawn on average), not a reason.
const TACTICAL_NOTE_MIN_CP = 30

function noteFor(line: DraftNode[], players: string, homeOf: (key: string) => string): string | null {
  const parts: string[] = []
  const mistake = line.find((n) => n.mistake)
  if (mistake?.mistake) {
    parts.push(`${labelOf(mistake)}? — ${percent(mistake.share)} dos jogadores de ${players} jogam; depois dele, ${formatCp(mistake.mistake.evalAfterCp)} para nós`)
  }
  const tactical = line.filter((n) => (n.trapCp ?? 0) >= TACTICAL_NOTE_MIN_CP)
  if (tactical.length > 0) {
    parts.push(`escolha tática: ${tactical.map((n) => `${labelOf(n)} (o adversário entrega ${formatCp(n.trapCp!).replace('+', '')} em média)`).join(', ')}`)
  }
  const { joins } = last(line)
  if (joins) parts.push(homeOf(joins))
  return parts.length > 0 ? parts.join(' | ') : null
}

const last = (line: DraftNode[]): DraftNode => line[line.length - 1]

function chainFromRoot(roots: DraftNode[], length: number): DraftNode[] {
  const chain: DraftNode[] = []
  let node = roots[0]
  while (node && chain.length < length) {
    chain.push(node)
    node = node.children[0]
  }
  return chain
}

function leafPaths(node: DraftNode): DraftNode[][] {
  if (node.children.length === 0) return [[node]]
  return node.children.flatMap(leafPaths).map((path) => [node, ...path])
}

// The most played continuation: at each opponent choice, the reply with the most games.
function mainPath(replies: DraftNode[]): DraftNode[] {
  if (replies.length === 0) return []
  const reply = [...replies].sort((a, b) => b.games - a.games)[0]
  const ours = reply.children[0]
  return ours ? [reply, ours, ...mainPath(ours.children)] : [reply]
}
