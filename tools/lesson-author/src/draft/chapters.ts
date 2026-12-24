import { positionKey } from '@chess-openings/domain'
import { formatLine, moveNumberOf, sideToMove } from '../chess/notation'
import { coverageOf, percent, type GameStats } from '../coverage'
import { formatCp } from '../sources/engine'
import type { Color } from '../chess/types'
import { labelOf, type DraftNode, type LineEnd } from './build'
import type { OpeningNames } from './names'

// Turns a repertoire tree into chapters (future lessons): splits it at the opponent's choices,
// puts the lessons in the order that helps most, and takes each main line to where the student
// can play alone. What a lesson teaches depends on the ones before it: many move orders lead to
// the same positions, and none of them is worth teaching twice.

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
  system: string[] // the scheme's moves (SAN); the first lesson shows them
  names: OpeningNames
  players: string // "1200–1399"
  finish: (line: DraftNode[], showCastling?: boolean) => Promise<LineEnd>
  settle: (line: DraftNode[]) => Promise<void> // only to the end of the exchange, for a variation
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
  lines: DraftNode[][] // from the first move of the game; the main one first
  end: LineEnd
  decisions: number // answers no lesson before it teaches
  quickStart: boolean
}

// Replies answered in a move or two are not a lesson each: they are taught together.
const SMALL_DECISIONS = 3
// Fewer new answers than this do not make a lesson.
const MIN_DECISIONS = 3
const MAX_TOGETHER = 10
const MIN_TRAP_REACH = 0.005
const QUICK_START_COVERAGE = 0.8
// Of what the whole course covers, where it does not get that far.
const QUICK_START_SHARE_OF_COURSE = 0.9

export async function planChapters(roots: DraftNode[], startLength: number, plan: ChapterPlan): Promise<DraftChapter[]> {
  const start = chainFromRoot(roots, startLength)
  let groups: Group[] = [{ path: start, replies: start[start.length - 1].children }]
  let lessons: Lesson[] = []
  // A split may only produce a lesson with nothing new, so the count that matters is the taught one.
  for (;;) {
    if (groups.length >= plan.lessons) lessons = await teach(groups, start, plan)
    if (lessons.length >= plan.lessons) break
    const [biggest] = groups
      .map((group) => ({ group, parts: divide(group) }))
      .filter(({ parts }) => parts.length > 1)
      .sort((a, b) => size(b.group.replies) - size(a.group.replies))
    if (!biggest) {
      lessons = await teach(groups, start, plan)
      break
    }
    groups = groups.flatMap((g) => (g === biggest.group ? biggest.parts : [g]))
  }
  return lessons.map((lesson) => toChapter(lesson, lessons, startLength, plan))
}

// Goes through the lessons in order. The main line of each is the one with most to teach that
// the student has not seen; a lesson left with almost nothing new gives its lines to the lessons
// that reach the same positions.
async function teach(groups: Group[], start: DraftNode[], plan: ChapterPlan): Promise<Lesson[]> {
  const opener = await openingLesson(groups, plan)
  const { ordered, quick } = await inOrder(groups, start, plan, opener?.group)
  const taught = new Set<string>()
  const lessons: Lesson[] = []
  for (const [i, group] of ordered.entries()) {
    const news = (line: DraftNode[]) => line.filter((n) => n.origin && !taught.has(keyOf(n)))
    const shown = opener?.group === group ? opener.line : null
    const byNews = linesOf(group).sort((a, b) => sum(news(b), (n) => n.reach) - sum(news(a), (n) => n.reach) || last(b).games - last(a).games)
    const first = byNews.find((line) => shown && startsWith(line, shown)) ?? byNews[0]
    const { line: main, end } = await finished(first, plan, shown !== null)
    const lines = [main]
    for (const line of byNews.filter((other) => other !== first)) {
      const whole = last(line).joins ? line : line.some((n) => n.mistake) ? (await finished(line, plan)).line : await settled(line, plan)
      if (!lines.some((other) => startsWith(other, whole))) lines.push(whole)
    }

    const fresh = new Set(lines.flatMap((line) => news(line).map(keyOf)))
    const small = i >= quick && fresh.size < MIN_DECISIONS && !isTrap(group)
    if (!small || !handOver(lines.filter((line) => news(line).length > 0), taught, lessons)) {
      lessons.push({ ...group, lines, end, decisions: fresh.size, quickStart: i < quick })
    }
    fresh.forEach((key) => taught.add(key))
  }
  return lessons
}

// The student should see the opening before anything else: the first lesson is the one whose main
// line plays most of the scheme, and among those the most common. Its line goes on to the castling.
// Never a trap.
async function openingLesson(groups: Group[], plan: ChapterPlan): Promise<{ group: Group; line: DraftNode[] } | null> {
  const candidates = groups
    .filter((group) => !isTrap(group))
    .flatMap((group) => linesOf(group).map((line) => ({ group, line })))
    .filter(({ line }) => !line.some((n) => n.mistake))
  const scheme = new Set(plan.system.filter((san) => !san.startsWith('O-O')).map(target))
  let best: { group: Group; line: DraftNode[]; shown: number } | null = null
  for (const { group, line } of candidates) {
    const whole = scheme.size > 0 ? (await finished(line, plan)).line : line
    const played = new Set(whole.filter((n) => n.color === plan.student).map((n) => target(n.san)))
    const shown = [...scheme].filter((move) => played.has(move)).length
    if (!best || shown > best.shown || (shown === best.shown && moreCommon(line, best.line))) best = { group, line, shown }
  }
  return best
}

// The piece and where it goes: "Nbd2" and "Nd2" are the same move of a scheme.
const target = (san: string): string => san.replace(/[+#x]/g, '').replace(/^([NBRQK])[a-h]?[1-8]?([a-h][1-8])$/, '$1$2')

// Whether the opponent's replies lead here more often, from the first one that differs.
function moreCommon(a: DraftNode[], b: DraftNode[]): boolean {
  const at = a.findIndex((n, i) => n.san !== b[i]?.san)
  return at >= 0 && at < b.length && a[at].reach > b[at].reach
}

// Moves each line to a lesson that reaches the position where it brings something new. Does
// nothing when one of them has nowhere to go.
function handOver(lines: DraftNode[][], taught: ReadonlySet<string>, lessons: Lesson[]): boolean {
  const moves: { lesson: Lesson; line: DraftNode[] }[] = []
  for (const line of lines) {
    const news = line.findIndex((n) => n.origin && !taught.has(keyOf(n)))
    const from = positionKey(line[news - 1].fenBefore)
    const found = lessons.flatMap((lesson) =>
      lesson.lines.flatMap((host) => {
        // One more reply where the lesson starts only fits a lesson about several of them.
        const first = lesson.replies.length > 1 ? lesson.path.length - 1 : lesson.path.length
        const at = host.findIndex((n, i) => i >= first && positionKey(n.fenAfter) === from)
        return at < 0 || isTrap(lesson) ? [] : [{ lesson, line: [...host.slice(0, at + 1), ...line.slice(news - 1)] }]
      }),
    )
    if (found.length === 0) return false
    moves.push(found[0])
  }
  for (const { lesson, line } of moves) {
    const reply = line[lesson.path.length]
    if (!lesson.replies.some((r) => r.san === reply.san)) lesson.replies = [...lesson.replies, reply]
    lesson.lines = [...lesson.lines.filter((other, i) => i === 0 || !startsWith(line, other)), line]
    lesson.decisions += line.filter((n) => n.origin && !taught.has(keyOf(n))).length
  }
  return true
}

// Extends a copy: the same line may be tried in several plans.
async function finished(line: DraftNode[], plan: ChapterPlan, showCastling = false): Promise<{ line: DraftNode[]; end: LineEnd }> {
  const copy = [...line.slice(0, -1), { ...last(line) }]
  const end = await plan.finish(copy, showCastling)
  return { line: copy, end }
}

async function settled(line: DraftNode[], plan: ChapterPlan): Promise<DraftNode[]> {
  const copy = [...line.slice(0, -1), { ...last(line) }]
  await plan.settle(copy)
  return copy
}

const linesOf = ({ path, replies }: Group): DraftNode[][] => replies.flatMap(leafPaths).map((rest) => [...path, ...rest])

const keyOf = (n: DraftNode): string => positionKey(n.fenBefore)

const isTrap = ({ replies }: Group): boolean => replies.length === 1 && replies[0].mistake !== null && replies[0].reach >= MIN_TRAP_REACH

const startsWith = (line: DraftNode[], start: DraftNode[]): boolean => start.every((n, i) => line[i]?.san === n.san)

const sum = <T,>(items: T[], value: (item: T) => number): number => items.reduce((total, item) => total + value(item), 0)

// Splits at the first point where the opponent has several replies.
function divide({ path, replies }: Group): Group[] {
  if (replies.length === 0) return []
  if (replies.length === 1) {
    const [reply] = replies
    const ours = reply.children[0]
    return ours ? divide({ path: [...path, reply, ours], replies: ours.children }) : []
  }
  const alone = replies.filter((r) => size([r]) > SMALL_DECISIONS || isTrap({ path, replies: [r] }))
  const packs: DraftNode[][] = []
  for (const reply of replies.filter((r) => !alone.includes(r))) {
    const last = packs[packs.length - 1]
    if (last && size([...last, reply]) <= MAX_TOGETHER) last.push(reply)
    else packs.push([reply])
  }
  return [...alone.map((r) => [r]), ...packs].map((together) => ({ path, replies: together }))
}

// Our answers under these moves, as the student sees them: a line that ends by joining another
// counts too.
function size(nodes: DraftNode[]): number {
  return sum(nodes, (n) => (n.origin ? 1 : 0) + size(n.children))
}

function decisionsOf(group: Group): Decision[] {
  const ours = linesOf(group).flatMap((line) => line.filter((n) => n.origin))
  return [...new Map(ours.map((n) => [keyOf(n), { key: keyOf(n), san: n.san, value: n.reach * n.lossCp }])).values()]
}

// After the lesson that opens the course, the quick start: the fewest lessons that carry the student through the opening's second
// decision in most games. Then the rest. In both, always the lesson that adds most to the ones
// before it.
async function inOrder(groups: Group[], start: DraftNode[], { student, stats }: ChapterPlan, opener?: Group): Promise<{ ordered: Group[]; quick: number }> {
  const startFen = last(start).fenAfter
  const move = moveNumberOf(startFen) + (student === 'w' && sideToMove(startFen) === 'b' ? 2 : 1)
  const decisions = new Map(groups.map((g) => [g, decisionsOf(g)]))
  const covered = async (some: Group[]) => {
    const book = new Map(some.flatMap((g) => decisions.get(g)!.map((d) => [d.key, d.san] as const)))
    return (await coverageOf(book, startFen, student, stats)).atMove.get(move) ?? 0
  }
  const added = (group: Group, before: Group[]) => {
    const known = new Set(before.flatMap((g) => decisions.get(g)!.map((d) => d.key)))
    return sum(decisions.get(group)!, (d) => (known.has(d.key) ? 0 : d.value))
  }
  const byValue = (some: Group[], before: Group[]) => {
    const left = [...some]
    const ordered: Group[] = []
    while (left.length > 0) {
      const values = left.map((g) => added(g, [...before, ...ordered]))
      ordered.push(...left.splice(values.indexOf(Math.max(...values)), 1))
    }
    return ordered
  }

  const goal = Math.min(QUICK_START_COVERAGE, QUICK_START_SHARE_OF_COURSE * (await covered(groups)))
  const opening = opener ? [opener] : []
  const quick = [...opening]
  let now = await covered(quick)
  while (now < goal && quick.length < groups.length) {
    let best: { group: Group; covered: number } | null = null
    for (const group of groups.filter((g) => !quick.includes(g))) {
      const after = await covered([...quick, group])
      if (!best || after > best.covered || (after === best.covered && added(group, quick) > added(best.group, quick))) best = { group, covered: after }
    }
    quick.push(best!.group)
    now = best!.covered
  }
  const first = [...opening, ...byValue(quick.filter((g) => g !== opener), opening)]
  return { ordered: [...first, ...byValue(groups.filter((g) => !quick.includes(g)), first)], quick: quick.length }
}

function toChapter(lesson: Lesson, lessons: Lesson[], startLength: number, plan: ChapterPlan): DraftChapter {
  const { path, replies, end, decisions, quickStart } = lesson
  const [main, ...others] = lesson.lines
  // Where a position met by another move order is taught.
  const homeOf = (key: string): string | null => {
    const at = lessons.findIndex((l) => l.lines.some((line) => line.some((n) => n.origin && !n.joins && keyOf(n) === key)))
    if (at < 0) return null
    return lessons[at] === lesson ? 'daqui segue como em outra linha desta lição' : `daqui segue como na lição ${at + 1}`
  }
  const lines = [main, ...others.sort((a, b) => last(b).reach - last(a).reach)].map((line, i): DraftLine => ({
    sans: line.map((n) => n.san),
    // The mistake every line answers is explained once.
    note: noteFor(i === 0 || !isTrap(lesson) ? line : line.slice(path.length + 1), last(line), plan.players, homeOf),
    punishment: line.some((n) => n.mistake !== null),
    end: i === 0 ? end : null,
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

// Tactical choices below this are noise (a tenth of a pawn on average), not a reason.
const TACTICAL_NOTE_MIN_CP = 30

function noteFor(line: DraftNode[], { joins }: DraftNode, players: string, homeOf: (key: string) => string | null): string | null {
  const parts: string[] = []
  const mistake = line.find((n) => n.mistake)
  if (mistake?.mistake) {
    parts.push(`${labelOf(mistake)}? — ${percent(mistake.share)} dos jogadores de ${players} jogam; depois dele, ${formatCp(mistake.mistake.evalAfterCp)} para nós`)
  }
  const tactical = line.filter((n) => (n.trapCp ?? 0) >= TACTICAL_NOTE_MIN_CP)
  if (tactical.length > 0) {
    parts.push(`escolha tática: ${tactical.map((n) => `${labelOf(n)} (o adversário entrega ${formatCp(n.trapCp!).replace('+', '')} em média)`).join(', ')}`)
  }
  const home = joins ? homeOf(joins) : null
  if (home) parts.push(home)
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
