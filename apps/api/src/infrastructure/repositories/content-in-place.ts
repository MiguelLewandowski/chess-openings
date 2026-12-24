import { Prisma } from '@prisma/client'
import { parseMoveAlternatives, positionKey, type IngestExerciseData, type IngestMoveNode, type IngestStudyData, type Language, type MoveAlternatives } from '@chess-openings/domain'
import type { PrismaService } from '../prisma.service'
import { collectMoves, orderedIds } from './prisma-content.repository'

// Updates an opening already in the database to a revised PGN without replacing its lessons
// and exercises. The normal re-import (PrismaContentRepository.upsertStudy) deletes the
// lessons, and the cascade takes the students' progress with them; here the Lesson and
// Exercise rows (and so UserProgress, PracticeSubmission…) keep their ids. Only an exercise
// whose content changed is touched: its fields are updated and its move tree is rebuilt.
// Engine data (absoluteCp, complexity) is not compared: the cloud eval answers differently
// from one day to the next, and a fix that only changes it is not a content change.

export interface StoredMove {
  id: string
  parentId: string | null
  san: string
  fen: string
  isOpponentResponse: boolean
  coachInsights: Prisma.JsonValue
  visualMarkers: Prisma.JsonValue
  alternatives: Prisma.JsonValue
}

export interface StoredExercise {
  id: string
  title: string
  type: string
  cardKind: string | null
  description: string | null
  initialFen: string | null
  // Ordered by id, as the lesson endpoint orders them: the first child is the main line.
  moves: StoredMove[]
}

export interface StoredLesson {
  id: string
  title: string
  order: number
  branch: string | null
  quickStart: boolean
  // Ordered by id: the order the import created them in (theory, practice, cards).
  exercises: StoredExercise[]
}

export interface StoredOpening {
  id: string
  name: string
  slug: string
  isTutorial: boolean
  language: Language
  lessons: StoredLesson[]
}

export interface ExerciseChange {
  exerciseId: string
  label: string
  before: { title: string; description: string | null; initialFen: string | null; moveCount: number; mainLine: string[] }
  after: { title: string; description: string | null; initialFen: string; moveCount: number; mainLine: string[] }
  // Comments that differ, by position in the tree ("1. e4", "1. e4 Kg7 2. Rh7+"…).
  comments: { at: string; before: string | null; after: string | null }[]
  // Moves of the tree that carry alternatives, before and after.
  alternatives: { before: number; after: number }
  data: IngestExerciseData
}

export interface LessonBranchChange {
  lessonId: string
  title: string
  before: string | null
  after: string | null
}

// A card the revised PGN no longer has. Its practices go to `heir`, so nobody loses history.
export interface CardRemoval {
  exerciseId: string
  label: string
  heir: { exerciseId: string; label: string }
  // The heir asks the same position: the student's review goes with it, the closest date wins.
  // Without it the card is Critical, which has no review of its own to lose.
  samePosition: boolean
}

export interface InPlacePlan {
  openingId: string
  removals: CardRemoval[]
  exercises: ExerciseChange[]
  branches: LessonBranchChange[]
  unchanged: number
}

export class StructureMismatchError extends Error {
  constructor(readonly problems: string[]) {
    super(`A estrutura do PGN não casa com a do banco (${problems.length} diferença(s)); nada foi gravado.`)
  }
}

// Pairs each lesson and exercise in the database with the one in the same position of the
// revised study and lists what changed. Any difference in shape (number, order or title of
// lessons and exercises, exercise type or card kind) aborts: the update is only safe when the
// students' progress still points to the same lesson. The one exception is a card left out of
// the PGN, which leaves the course (see planRemovals).
export function planInPlaceUpdate(stored: StoredOpening, revised: IngestStudyData): InPlacePlan {
  const next = withStoredAlternatives(stored, revised)
  const { kept, removed } = withoutRemovedCards(stored, next)
  assertSameStructure(kept, next)
  const removals = planRemovals(kept, removed)

  const exercises: ExerciseChange[] = []
  const branches: LessonBranchChange[] = []
  let unchanged = 0
  kept.lessons.forEach((lesson, i) => {
    const nextLesson = next.lessons[i]
    if (lesson.branch !== nextLesson.branch) {
      branches.push({ lessonId: lesson.id, title: lesson.title, before: lesson.branch, after: nextLesson.branch })
    }
    lesson.exercises.forEach((exercise, j) => {
      const change = diffExercise(lesson.title, exercise, nextLesson.exercises[j])
      if (change) exercises.push(change)
      else unchanged++
    })
  })
  return { openingId: stored.id, removals, exercises, branches, unchanged }
}

interface RemovedCard {
  exercise: StoredExercise
  lesson: StoredLesson
}

// In a lesson with fewer cards in the PGN, the cards pair by kind and position instead of by
// order; the ones left over are the removed ones. A lesson that does not pair this way stays
// whole, and assertSameStructure reports it.
function withoutRemovedCards(stored: StoredOpening, next: IngestStudyData): { kept: StoredOpening; removed: RemovedCard[] } {
  const removed: RemovedCard[] = []
  const keyOf = (e: { type: string; cardKind: string | null; initialFen: string | null }) =>
    e.cardKind ? `${e.cardKind}|${positionKey(e.initialFen ?? '')}` : e.type
  const lessons = stored.lessons.map((lesson, i) => {
    const wanted = next.lessons[i]?.exercises.map(keyOf) ?? []
    if (wanted.length >= lesson.exercises.length) return lesson
    const left = [...lesson.exercises]
    const paired = wanted.flatMap((key) => {
      const at = left.findIndex((e) => keyOf(e) === key)
      return at < 0 ? [] : left.splice(at, 1)
    })
    if (paired.length !== wanted.length || left.some((e) => e.cardKind === null)) return lesson
    removed.push(...left.map((exercise) => ({ exercise, lesson })))
    return { ...lesson, exercises: paired }
  })
  return { kept: { ...stored, lessons }, removed }
}

// Every removed card needs an heir: the first card of the course with the same kind and
// position or, for a Critical card with none, the closest lesson's card. A Trap without an equal
// is refused: its review would vanish from the student's deck.
function planRemovals(kept: StoredOpening, removed: RemovedCard[]): CardRemoval[] {
  const cards = kept.lessons.flatMap((lesson) => lesson.exercises.filter((e) => e.cardKind).map((exercise) => ({ exercise, lesson })))
  const labelOf = ({ exercise, lesson }: RemovedCard) => `${lesson.title} › ${exercise.title}`
  const problems: string[] = []
  const removals = removed.flatMap((card): CardRemoval[] => {
    const equal = cards.find(
      ({ exercise: e }) => e.cardKind === card.exercise.cardKind && positionKey(e.initialFen ?? '') === positionKey(card.exercise.initialFen ?? ''),
    )
    const distance = (other: RemovedCard) => Math.abs(other.lesson.order - card.lesson.order)
    const heir = equal ?? (card.exercise.cardKind === 'CRITICAL' ? [...cards].sort((a, b) => distance(a) - distance(b))[0] : undefined)
    if (!heir) {
      problems.push(`${labelOf(card)}: saiu do PGN e não há outro cartão que herde a revisão dele`)
      return []
    }
    return [
      {
        exerciseId: card.exercise.id,
        label: labelOf(card),
        heir: { exerciseId: heir.exercise.id, label: labelOf(heir) },
        samePosition: equal !== undefined,
      },
    ]
  })
  if (problems.length > 0) throw new StructureMismatchError(problems)
  return removals
}

// A PGN written before the alternatives existed has none, and applying it must not erase the
// ones in the database: each move takes those of the same move in the same position. A PGN with
// any of them is the source of truth for the whole course.
function withStoredAlternatives(stored: StoredOpening, next: IngestStudyData): IngestStudyData {
  const exercisesOf = next.lessons.flatMap((lesson) => lesson.exercises)
  const carries = (nodes: IngestMoveNode[]): boolean => nodes.some((n) => n.alternatives || carries(n.children))
  if (exercisesOf.some((exercise) => carries(exercise.moves))) return next

  // The position after a move and its SAN name the move whatever the exercise.
  const keyOf = (move: { fen: string; san: string }) => `${positionKey(move.fen)}|${move.san}`
  const known = new Map<string, MoveAlternatives>()
  for (const move of stored.lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves))) {
    const alternatives = parseMoveAlternatives(move.alternatives)
    if (alternatives) known.set(keyOf(move), alternatives)
  }
  if (known.size === 0) return next

  const fill = (nodes: IngestMoveNode[]): IngestMoveNode[] =>
    nodes.map((n) => ({ ...n, alternatives: n.isOpponentResponse ? null : (known.get(keyOf(n)) ?? null), children: fill(n.children) }))
  return {
    ...next,
    lessons: next.lessons.map((lesson) => ({
      ...lesson,
      exercises: lesson.exercises.map((exercise) => ({ ...exercise, moves: fill(exercise.moves) })),
    })),
  }
}

function assertSameStructure(stored: StoredOpening, next: IngestStudyData): void {
  const problems: string[] = []
  if (stored.lessons.length !== next.lessons.length) {
    problems.push(`lições: ${stored.lessons.length} no banco, ${next.lessons.length} no PGN`)
  }
  stored.lessons.forEach((lesson, i) => {
    const nextLesson = next.lessons[i]
    if (!nextLesson) return
    if (lesson.title !== nextLesson.title) problems.push(`lição ${i + 1}: "${lesson.title}" no banco, "${nextLesson.title}" no PGN`)
    if (lesson.exercises.length !== nextLesson.exercises.length) {
      problems.push(`"${lesson.title}": ${lesson.exercises.length} exercício(s) no banco, ${nextLesson.exercises.length} no PGN`)
      return
    }
    lesson.exercises.forEach((exercise, j) => {
      const nextExercise = nextLesson.exercises[j]
      if (exercise.type !== nextExercise.type || exercise.cardKind !== nextExercise.cardKind) {
        problems.push(`"${lesson.title}", exercício ${j + 1}: ${kindOf(exercise)} no banco, ${kindOf(nextExercise)} no PGN`)
      }
    })
  })
  if (problems.length > 0) throw new StructureMismatchError(problems)
}

// --- Text-only mode -------------------------------------------------------------------------
// For a course whose moves stay the same and only its words change (a comment, an arrow, a
// card's question). Every Move keeps its row and id; only coachInsights and visualMarkers of
// the moves that changed, and the title and description of the exercises that changed, are
// written (with the alternatives, which are also words about the move). Moves pair by their path of SANs from the exercise's first move, and the trees must
// be identical (same moves, same order of variations, same starting position): a different
// move is not a text fix, and aborts.

export interface MoveTextChange {
  moveId: string
  label: string
  at: string
  before: { comment: string | null; visualMarkers: string; alternatives: string }
  after: { comment: string | null; visualMarkers: string; alternatives: string }
  data: Pick<IngestMoveNode, 'coachInsights' | 'visualMarkers' | 'alternatives'>
}

export interface ExerciseTextChange {
  exerciseId: string
  label: string
  before: { title: string; description: string | null }
  after: { title: string; description: string | null }
}

export interface TextPlan {
  openingId: string
  moves: MoveTextChange[]
  exercises: ExerciseTextChange[]
}

export function planTextUpdate(stored: StoredOpening, revised: IngestStudyData): TextPlan {
  const next = withStoredAlternatives(stored, revised)
  assertSameStructure(stored, next)
  const problems: string[] = []
  const moves: MoveTextChange[] = []
  const exercises: ExerciseTextChange[] = []

  stored.lessons.forEach((lesson, i) => {
    lesson.exercises.forEach((exercise, j) => {
      const nextExercise = next.lessons[i].exercises[j]
      const label = `${lesson.title} › ${exercise.title}`
      if (exercise.initialFen !== nextExercise.initialFen) {
        problems.push(`${label}: posição inicial mudou (${exercise.initialFen} → ${nextExercise.initialFen})`)
        return
      }
      const storedPaths = storedMovePaths(exercise.moves)
      const nextPaths = ingestMovePaths(nextExercise.moves)
      const storedKeys = storedPaths.map((p) => p.at)
      const nextKeys = nextPaths.map((p) => p.at)
      if (storedKeys.join('|') !== nextKeys.join('|')) {
        const firstDiff = storedKeys.findIndex((k, n) => k !== nextKeys[n])
        const where = firstDiff >= 0 ? firstDiff : storedKeys.length
        problems.push(`${label}: lances diferentes a partir de "${storedKeys[where] ?? '(fim)'}" no banco / "${nextKeys[where] ?? '(fim)'}" no PGN`)
        return
      }
      if (exercise.title !== nextExercise.title || exercise.description !== nextExercise.description) {
        exercises.push({
          exerciseId: exercise.id,
          label,
          before: { title: exercise.title, description: exercise.description },
          after: { title: nextExercise.title, description: nextExercise.description },
        })
      }
      storedPaths.forEach((s, n) => {
        const node = nextPaths[n].node
        const beforeInsights = canonical(s.move.coachInsights)
        const afterInsights = canonical(node.coachInsights)
        const beforeMarkers = canonical(s.move.visualMarkers)
        const afterMarkers = canonical(node.visualMarkers)
        const beforeAlternatives = canonical(s.move.alternatives)
        const afterAlternatives = canonical(node.alternatives)
        if (beforeInsights === afterInsights && beforeMarkers === afterMarkers && beforeAlternatives === afterAlternatives) return
        moves.push({
          moveId: s.move.id,
          label,
          at: s.at,
          before: { comment: commentText(beforeInsights), visualMarkers: beforeMarkers, alternatives: beforeAlternatives },
          after: { comment: commentText(afterInsights), visualMarkers: afterMarkers, alternatives: afterAlternatives },
          data: { coachInsights: node.coachInsights ?? null, visualMarkers: node.visualMarkers ?? null, alternatives: node.alternatives ?? null },
        })
      })
    })
  })
  if (problems.length > 0) throw new StructureMismatchError(problems)
  return { openingId: stored.id, moves, exercises }
}

// Moves in preorder (children in the order the lesson endpoint shows them), each with the
// SANs that lead to it.
function storedMovePaths(moves: StoredMove[]): { at: string; move: StoredMove }[] {
  const sorted = [...moves].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const out: { at: string; move: StoredMove }[] = []
  const visit = (parentId: string | null, at: string) => {
    for (const move of sorted.filter((m) => m.parentId === parentId)) {
      const path = at ? `${at} ${move.san}` : move.san
      out.push({ at: path, move })
      visit(move.id, path)
    }
  }
  visit(null, '')
  return out
}

function ingestMovePaths(nodes: IngestMoveNode[], at = ''): { at: string; node: IngestMoveNode }[] {
  return nodes.flatMap((node) => {
    const path = at ? `${at} ${node.san}` : node.san
    return [{ at: path, node }, ...ingestMovePaths(node.children, path)]
  })
}

// One transaction; ids, moves and engine data stay as they are.
export async function applyTextUpdate(prisma: PrismaService, plan: TextPlan): Promise<void> {
  if (plan.moves.length === 0 && plan.exercises.length === 0) return
  await prisma.$transaction(
    async (tx) => {
      for (const change of plan.exercises) {
        await tx.exercise.update({ where: { id: change.exerciseId }, data: { title: change.after.title, description: change.after.description } })
      }
      for (const change of plan.moves) {
        await tx.move.update({
          where: { id: change.moveId },
          data: {
            coachInsights: jsonOrNull(change.data.coachInsights),
            visualMarkers: jsonOrNull(change.data.visualMarkers),
            alternatives: jsonOrNull(change.data.alternatives),
          },
        })
      }
    },
    { timeout: 120_000 },
  )
}

const jsonOrNull = (value: unknown): Prisma.InputJsonValue | typeof Prisma.DbNull =>
  value === null || value === undefined ? Prisma.DbNull : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue)

const kindOf = (e: { type: string; cardKind: string | null }): string => (e.cardKind ? `${e.type}/${e.cardKind}` : e.type)

// What the app shows of a move, in a form that compares equal however it was stored (jsonb
// reorders object keys, and an absent JSON column reads back as null).
interface ComparableNode {
  san: string
  fen: string
  isOpponentResponse: boolean
  coachInsights: string
  visualMarkers: string
  alternatives: string
  children: ComparableNode[]
}

function diffExercise(lessonTitle: string, stored: StoredExercise, next: IngestExerciseData): ExerciseChange | null {
  const before = storedTree(stored.moves)
  const after = next.moves.map(fromIngest)
  const same =
    stored.title === next.title &&
    stored.description === next.description &&
    stored.initialFen === next.initialFen &&
    canonical(before) === canonical(after)
  if (same) return null

  const beforeComments = commentsByPosition(before)
  const afterComments = commentsByPosition(after)
  const positions = [...new Set([...beforeComments.keys(), ...afterComments.keys()])]
  return {
    exerciseId: stored.id,
    label: `${lessonTitle} › ${next.title}`,
    before: {
      title: stored.title,
      description: stored.description,
      initialFen: stored.initialFen,
      moveCount: stored.moves.length,
      mainLine: mainLine(before),
    },
    after: {
      title: next.title,
      description: next.description,
      initialFen: next.initialFen,
      moveCount: countNodes(after),
      mainLine: mainLine(after),
    },
    comments: positions
      .map((key) => {
        const b = beforeComments.get(key)
        const a = afterComments.get(key)
        return { at: (a ?? b)?.at ?? key, before: b?.comment ?? null, after: a?.comment ?? null }
      })
      .filter((c) => c.before !== c.after),
    alternatives: { before: countAlternatives(before), after: countAlternatives(after) },
    data: next,
  }
}

function storedTree(moves: StoredMove[]): ComparableNode[] {
  const sorted = [...moves].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const build = (parentId: string | null): ComparableNode[] =>
    sorted
      .filter((m) => m.parentId === parentId)
      .map((m) => ({
        san: m.san,
        fen: m.fen,
        isOpponentResponse: m.isOpponentResponse,
        coachInsights: canonical(m.coachInsights),
        visualMarkers: canonical(m.visualMarkers),
        alternatives: canonical(m.alternatives),
        children: build(m.id),
      }))
  return build(null)
}

function fromIngest(node: IngestMoveNode): ComparableNode {
  return {
    san: node.san,
    fen: node.fen,
    isOpponentResponse: node.isOpponentResponse,
    coachInsights: canonical(node.coachInsights),
    visualMarkers: canonical(node.visualMarkers),
    alternatives: canonical(node.alternatives),
    children: node.children.map(fromIngest),
  }
}

// JSON with sorted keys; undefined and null are the same (no value stored).
export function canonical(value: unknown): string {
  const normalize = (v: unknown): unknown => {
    if (v === undefined || v === null) return null
    if (Array.isArray(v)) return v.map(normalize)
    if (typeof v === 'object') {
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, val]) => [k, normalize(val)]),
      )
    }
    return v
  }
  return JSON.stringify(normalize(value))
}

const countNodes = (nodes: ComparableNode[]): number => nodes.reduce((n, node) => n + 1 + countNodes(node.children), 0)

const countAlternatives = (nodes: ComparableNode[]): number =>
  nodes.reduce((n, node) => n + (node.alternatives === 'null' ? 0 : 1) + countAlternatives(node.children), 0)

function mainLine(nodes: ComparableNode[]): string[] {
  const sans: string[] = []
  let next = nodes[0]
  while (next) {
    sans.push(next.san)
    next = next.children[0]
  }
  return sans
}

// Comments keyed by the move's place in the tree (child indexes), so a move that only changed
// its SAN (the king going to h4 instead of f8) still pairs with the one it replaced. Labeled
// with the moves that lead to it.
function commentsByPosition(nodes: ComparableNode[], key = '', at = ''): Map<string, { at: string; comment: string | null }> {
  const out = new Map<string, { at: string; comment: string | null }>()
  nodes.forEach((node, i) => {
    const nodeKey = key ? `${key}.${i}` : `${i}`
    const nodeAt = at ? `${at} ${node.san}` : node.san
    out.set(nodeKey, { at: nodeAt, comment: commentText(node.coachInsights) })
    for (const [k, v] of commentsByPosition(node.children, nodeKey, nodeAt)) out.set(k, v)
  })
  return out
}

function commentText(json: string): string | null {
  const parsed: unknown = JSON.parse(json)
  if (parsed && typeof parsed === 'object' && 'comment' in parsed) {
    const { comment } = parsed as { comment: unknown }
    return typeof comment === 'string' ? comment : null
  }
  return null
}

export async function loadStoredOpening(prisma: PrismaService, slug: string): Promise<StoredOpening | null> {
  return prisma.opening.findUnique({
    where: { slug },
    select: {
      id: true,
      name: true,
      slug: true,
      isTutorial: true,
      language: true,
      lessons: {
        orderBy: { order: 'asc' },
        select: {
          id: true,
          title: true,
          order: true,
          branch: true,
          quickStart: true,
          exercises: {
            orderBy: { id: 'asc' },
            select: {
              id: true,
              title: true,
              type: true,
              cardKind: true,
              description: true,
              initialFen: true,
              moves: {
                orderBy: { id: 'asc' },
                select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, coachInsights: true, visualMarkers: true, alternatives: true },
              },
            },
          },
        },
      },
    },
  })
}

// One transaction: an exercise is never left without its moves. The new moves get ids from
// the same generator as the import, so the main line still sorts first among siblings.
export async function applyInPlaceUpdate(prisma: PrismaService, plan: InPlacePlan): Promise<void> {
  if (plan.removals.length === 0 && plan.exercises.length === 0 && plan.branches.length === 0) return
  await prisma.$transaction(
    async (tx) => {
      await removeCards(tx, plan.removals)
      const nextId = orderedIds()
      const moves: Prisma.MoveCreateManyInput[] = []
      for (const change of plan.exercises) {
        const { title, description, initialFen } = change.data
        await tx.exercise.update({ where: { id: change.exerciseId }, data: { title, description, initialFen } })
        await tx.move.deleteMany({ where: { exerciseId: change.exerciseId } })
        collectMoves(change.data.moves, change.exerciseId, null, moves, nextId)
      }
      if (moves.length > 0) await tx.move.createMany({ data: moves })
      for (const branch of plan.branches) {
        await tx.lesson.update({ where: { id: branch.lessonId }, data: { branch: branch.after } })
      }
    },
    { timeout: 120_000 },
  )
}

async function removeCards(tx: Prisma.TransactionClient, removals: CardRemoval[]): Promise<void> {
  const copies = new Map<string, string[]>()
  for (const { exerciseId, heir, samePosition } of removals) {
    await tx.practiceSubmission.updateMany({ where: { exerciseId }, data: { exerciseId: heir.exerciseId } })
    if (samePosition) copies.set(heir.exerciseId, [...(copies.get(heir.exerciseId) ?? []), exerciseId])
  }
  for (const [heirId, ids] of copies) await mergeProgress(tx, heirId, ids)
  await tx.exercise.deleteMany({ where: { id: { in: removals.map((r) => r.exerciseId) } } })
}

// Of the copies a student has a review for, the one that comes back first stays whole (date,
// interval and ease belong together) and moves to the heir.
async function mergeProgress(tx: Prisma.TransactionClient, heirId: string, copyIds: string[]): Promise<void> {
  const rows = await tx.userProgress.findMany({
    where: { exerciseId: { in: [heirId, ...copyIds] } },
    select: { id: true, userId: true, exerciseId: true, nextReview: true, updatedAt: true },
    orderBy: [{ nextReview: 'asc' }, { id: 'asc' }],
  })
  const byUser = new Map<string, typeof rows>()
  for (const row of rows) byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row])
  for (const [closest, ...others] of byUser.values()) {
    await tx.userProgress.deleteMany({ where: { id: { in: others.map((r) => r.id) } } })
    const updatedAt = new Date(Math.max(closest.updatedAt.getTime(), ...others.map((r) => r.updatedAt.getTime())))
    await tx.userProgress.update({ where: { id: closest.id }, data: { exerciseId: heirId, updatedAt } })
  }
}
