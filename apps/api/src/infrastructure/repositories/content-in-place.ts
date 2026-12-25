import { Prisma } from '@prisma/client'
import { lineChanged, parseChallenges, parseLessonNext, parseMoveAlternatives, parseMoveSource, positionKey, writeSourceTag, type Challenge, type IngestExerciseData, type IngestLessonData, type IngestMoveNode, type IngestStudyData, type Language, type LessonNext, type LessonPart, type MoveAlternatives } from '@chess-openings/domain'
import type { PrismaService } from '../prisma.service'
import { pairContent } from './content-pairing'
import { collectMoves, insertContent, orderedIds } from './prisma-content.repository'

// Brings an opening already in the database to a revised PGN without replacing its lessons. The
// normal re-import (PrismaContentRepository.upsertStudy) deletes them, and the cascade takes the
// students' progress; here every Lesson and Exercise row the course still has keeps its id (see
// pairContent), what is new comes in, and what left the course is retired: hidden, with the
// progress on it kept. Only an exercise whose content changed has its move tree rebuilt.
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
  share: number | null
}

export interface StoredExercise {
  id: string
  title: string
  type: string
  cardKind: string | null
  description: string | null
  initialFen: string | null
  retiredAt: Date | null
  // See Challenge.
  challenges: Prisma.JsonValue
  // Ordered by id, as the lesson endpoint orders them: the first child is the main line.
  moves: StoredMove[]
}

export interface StoredLesson {
  id: string
  title: string
  order: number
  branch: string | null
  quickStart: boolean
  part: LessonPart
  promise: string | null
  // See LessonNext.
  next: Prisma.JsonValue
  sourceKey: string
  retiredAt: Date | null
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

interface TextDiff {
  at: string
  before: string | null
  after: string | null
}

export interface ExerciseChange {
  exerciseId: string
  label: string
  before: { title: string; description: string | null; initialFen: string | null; moveCount: number; mainLine: string[] }
  after: { title: string; description: string | null; initialFen: string; moveCount: number; mainLine: string[] }
  // Comments that differ, by position in the tree ("1. e4", "1. e4 Kg7 2. Rh7+"…).
  comments: TextDiff[]
  // The videos the moves point to (see MoveSource), as the PGN writes them.
  sources: TextDiff[]
  // The series, for a lesson made of them.
  challenges: { before: number; after: number; changed: number[] }
  // Moves of the tree that carry alternatives, before and after.
  alternatives: { before: number; after: number }
  data: IngestExerciseData
}

type LessonFields = Pick<StoredLesson, 'title' | 'order' | 'branch' | 'quickStart' | 'part' | 'promise'> & { next: LessonNext | null }

export interface LessonChange {
  lessonId: string
  before: LessonFields
  after: LessonFields
  returns: boolean // it had left the course
}

// The exercise is now in another lesson, asks as another kind of card, or is back in the course.
export interface ExercisePlacement {
  exerciseId: string
  label: string
  lessonId: string | null // null: a new lesson, `newLesson` of the plan
  newLesson: number | null
  cardKind: IngestExerciseData['cardKind']
  returns: boolean
}

export interface RetiredExercise {
  exerciseId: string
  label: string
  // Another card of the same kind asks the same position: the student's review goes on there, with
  // the closest date.
  heir: { exerciseId: string; label: string } | null
}

export interface InPlacePlan {
  openingId: string
  lessons: LessonChange[]
  newLessons: IngestLessonData[] // without the exercises that already exist
  newExercises: { lessonId: string; label: string; data: IngestExerciseData }[]
  exercises: ExerciseChange[]
  // Lessons whose practice now asks for moves it did not have: who practised before sees them first.
  lineChanges: { lessonId: string; title: string }[]
  placements: ExercisePlacement[]
  retiredLessons: { lessonId: string; title: string }[]
  retiredExercises: RetiredExercise[]
  unchanged: number
}

export const isEmptyPlan = (plan: InPlacePlan): boolean =>
  [plan.lessons, plan.newLessons, plan.newExercises, plan.exercises, plan.placements, plan.retiredLessons, plan.retiredExercises].every((list) => list.length === 0)

export class StructureMismatchError extends Error {
  constructor(readonly problems: string[]) {
    super(`A estrutura do PGN não casa com a do banco (${problems.length} diferença(s)); nada foi gravado.`)
  }
}

export function planInPlaceUpdate(stored: StoredOpening, revised: IngestStudyData): InPlacePlan {
  const next = withStoredMeasures(stored, revised)
  const pairing = pairContent(stored.lessons, next.lessons)
  const isNew = next.lessons.filter((_, i) => !pairing.lessons[i])
  const plan: InPlacePlan = {
    openingId: stored.id,
    lessons: [],
    newLessons: isNew.map((lesson) => ({ ...lesson, exercises: pairing.exercises.filter((e) => next.lessons[e.lesson] === lesson && !e.stored).map((e) => e.data) })),
    newExercises: [],
    exercises: [],
    lineChanges: [],
    placements: [],
    retiredLessons: [],
    retiredExercises: [],
    unchanged: 0,
  }

  pairing.lessons.forEach((lesson, i) => {
    if (!lesson) return
    const revised = next.lessons[i]
    // What the file does not say stays as it is stored.
    const kept = { promise: revised.promise === undefined ? lesson.promise : revised.promise, next: revised.next === undefined ? lesson.next : revised.next }
    const [before, after] = [fieldsOf(lesson), fieldsOf({ ...revised, ...kept })]
    if (lesson.retiredAt || canonical(before) !== canonical(after)) plan.lessons.push({ lessonId: lesson.id, before, after, returns: lesson.retiredAt !== null })
  })

  const homeOf = new Map(stored.lessons.flatMap((lesson) => lesson.exercises.map((e) => [e.id, lesson] as const)))
  for (const { data, lesson, stored: exercise } of pairing.exercises) {
    const { title } = next.lessons[lesson]
    const home = pairing.lessons[lesson]
    if (!exercise) {
      if (home) plan.newExercises.push({ lessonId: home.id, label: `${title} › ${data.title}`, data })
      continue
    }
    const placed = homeOf.get(exercise.id)!.id === home?.id && exercise.cardKind === data.cardKind && !exercise.retiredAt
    if (!placed) {
      plan.placements.push({
        exerciseId: exercise.id,
        label: `${title} › ${data.title}`,
        lessonId: home?.id ?? null,
        newLesson: home ? null : isNew.indexOf(next.lessons[lesson]),
        cardKind: data.cardKind,
        returns: exercise.retiredAt !== null,
      })
    }
    const change = diffExercise(title, exercise, data)
    if (change) plan.exercises.push(change)
    else if (placed) plan.unchanged++
    if (change && home && data.type === 'PRACTICE' && data.cardKind === null && lineChanged(change.before.mainLine, change.after.mainLine)) {
      plan.lineChanges.push({ lessonId: home.id, title })
    }
  }

  plan.retiredLessons = stored.lessons
    .filter((lesson) => !lesson.retiredAt && !pairing.lessons.includes(lesson))
    .map(({ id, title }) => ({ lessonId: id, title }))
  plan.retiredExercises = planRetirements(stored, pairing.exercises.flatMap((e) => e.stored ?? []))
  return plan
}

const fieldsOf = ({ title, order, branch, quickStart, part, promise, next }: Omit<LessonFields, 'next'> & { next: unknown }): LessonFields => ({ title, order, branch, quickStart, part, promise, next: parseLessonNext(next) })

function planRetirements(stored: StoredOpening, kept: StoredExercise[]): RetiredExercise[] {
  const all = stored.lessons.flatMap((lesson) => lesson.exercises.map((exercise) => ({ exercise, label: `${lesson.title} › ${exercise.title}` })))
  const asks = (e: StoredExercise) => (e.cardKind ? `${e.cardKind} ${positionKey(e.initialFen ?? '')}` : null)
  return all.flatMap(({ exercise, label }) => {
    if (exercise.retiredAt || kept.includes(exercise)) return []
    const heir = all.find((other) => kept.includes(other.exercise) && asks(exercise) !== null && asks(other.exercise) === asks(exercise))
    return [{ exerciseId: exercise.id, label, heir: heir ? { exerciseId: heir.exercise.id, label: heir.label } : null }]
  })
}

// The course as the students see it.
export function withoutRetired(opening: StoredOpening): StoredOpening {
  return {
    ...opening,
    lessons: opening.lessons.filter((l) => !l.retiredAt).map((l) => ({ ...l, exercises: l.exercises.filter((e) => !e.retiredAt) })),
  }
}

// A PGN written before the alternatives existed has none, and applying it must not erase the
// ones in the database: each move takes those of the same move in the same position. A PGN with
// any of them is the source of truth for the whole course. The shares work the same way, apart: a
// PGN may bring one and not the other.
function withStoredMeasures(stored: StoredOpening, next: IngestStudyData): IngestStudyData {
  const roots = next.lessons.flatMap((lesson) => lesson.exercises.flatMap((exercise) => exercise.moves))
  const some = (nodes: IngestMoveNode[], has: (node: IngestMoveNode) => boolean): boolean => nodes.some((n) => has(n) || some(n.children, has))
  const ownAlternatives = some(roots, (n) => Boolean(n.alternatives))
  const ownShares = some(roots, (n) => typeof n.share === 'number')
  if (ownAlternatives && ownShares) return next

  // The position after a move and its SAN name the move whatever the exercise.
  const keyOf = (move: { fen: string; san: string }) => `${positionKey(move.fen)}|${move.san}`
  const alternativesOf = new Map<string, MoveAlternatives>()
  const shareOf = new Map<string, number>()
  for (const move of stored.lessons.flatMap((l) => l.exercises.flatMap((e) => e.moves))) {
    const alternatives = parseMoveAlternatives(move.alternatives)
    if (alternatives) alternativesOf.set(keyOf(move), alternatives)
    if (move.share !== null) shareOf.set(keyOf(move), move.share)
  }

  const fill = (nodes: IngestMoveNode[]): IngestMoveNode[] =>
    nodes.map((n) => ({
      ...n,
      alternatives: ownAlternatives ? n.alternatives : n.isOpponentResponse ? null : (alternativesOf.get(keyOf(n)) ?? null),
      share: ownShares ? n.share : (shareOf.get(keyOf(n)) ?? null),
      children: fill(n.children),
    }))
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
// written (with the alternatives and the share, which are also facts about the move). Moves pair by their path of SANs from the exercise's first move, and the trees must
// be identical (same moves, same order of variations, same starting position): a different
// move is not a text fix, and aborts.

interface MoveText {
  comment: string | null
  source: string | null
  visualMarkers: string
  alternatives: string
  share: number | null
}

export interface MoveTextChange {
  moveId: string
  label: string
  at: string
  before: MoveText
  after: MoveText
  data: Pick<IngestMoveNode, 'coachInsights' | 'visualMarkers' | 'alternatives' | 'share'>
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

export function planTextUpdate(whole: StoredOpening, revised: IngestStudyData): TextPlan {
  const stored = withoutRetired(whole)
  const next = withStoredMeasures(stored, revised)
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
      if (canonical(exercise.challenges) !== canonical(nextExercise.challenges)) {
        problems.push(`${label}: desafio mudou; atualize sem --texto`)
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
        const share = node.share ?? null
        if (beforeInsights === afterInsights && beforeMarkers === afterMarkers && beforeAlternatives === afterAlternatives && s.move.share === share) return
        moves.push({
          moveId: s.move.id,
          label,
          at: s.at,
          before: { comment: commentText(beforeInsights), source: sourceText(beforeInsights), visualMarkers: beforeMarkers, alternatives: beforeAlternatives, share: s.move.share },
          after: { comment: commentText(afterInsights), source: sourceText(afterInsights), visualMarkers: afterMarkers, alternatives: afterAlternatives, share },
          data: { coachInsights: node.coachInsights ?? null, visualMarkers: node.visualMarkers ?? null, alternatives: node.alternatives ?? null, share },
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
            share: change.data.share,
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
  share: number | null
  children: ComparableNode[]
}

function diffExercise(lessonTitle: string, stored: StoredExercise, next: IngestExerciseData): ExerciseChange | null {
  const before = storedTree(stored.moves)
  const after = next.moves.map(fromIngest)
  const same =
    stored.title === next.title &&
    stored.description === next.description &&
    stored.initialFen === next.initialFen &&
    canonical(stored.challenges) === canonical(next.challenges) &&
    canonical(before) === canonical(after)
  if (same) return null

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
    comments: diffTexts(before, after, commentText),
    sources: diffTexts(before, after, sourceText),
    challenges: diffChallenges(parseChallenges(stored.challenges) ?? [], next.challenges ?? []),
    alternatives: { before: countAlternatives(before), after: countAlternatives(after) },
    data: next,
  }
}

// By place in the series, from 1.
function diffChallenges(before: Challenge[], after: Challenge[]): ExerciseChange['challenges'] {
  const longest = before.length > after.length ? before : after
  return { before: before.length, after: after.length, changed: longest.flatMap((_, i) => (canonical(before[i]) === canonical(after[i]) ? [] : [i + 1])) }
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
        share: m.share,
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
    share: node.share ?? null,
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

function diffTexts(before: ComparableNode[], after: ComparableNode[], read: ReadInsight): TextDiff[] {
  const [old, next] = [textsByPosition(before, read), textsByPosition(after, read)]
  return [...new Set([...old.keys(), ...next.keys()])]
    .map((key) => {
      const [b, a] = [old.get(key), next.get(key)]
      return { at: (a ?? b)?.at ?? key, before: b?.text ?? null, after: a?.text ?? null }
    })
    .filter((c) => c.before !== c.after)
}

type ReadInsight = (coachInsights: string) => string | null

// Comments (or videos) keyed by the move's place in the tree (child indexes), so a move that only changed
// its SAN (the king going to h4 instead of f8) still pairs with the one it replaced. Labeled
// with the moves that lead to it.
function textsByPosition(nodes: ComparableNode[], read: ReadInsight, key = '', at = ''): Map<string, { at: string; text: string | null }> {
  const out = new Map<string, { at: string; text: string | null }>()
  nodes.forEach((node, i) => {
    const nodeKey = key ? `${key}.${i}` : `${i}`
    const nodeAt = at ? `${at} ${node.san}` : node.san
    out.set(nodeKey, { at: nodeAt, text: read(node.coachInsights) })
    for (const [k, v] of textsByPosition(node.children, read, nodeKey, nodeAt)) out.set(k, v)
  })
  return out
}

function commentText(json: string): string | null {
  const parsed: unknown = JSON.parse(json)
  if (parsed && typeof parsed === 'object' && 'comment' in parsed) {
    const { comment } = parsed as { comment: unknown }
    return typeof comment === 'string' && comment ? comment : null
  }
  return null
}

function sourceText(json: string): string | null {
  const source = parseMoveSource((JSON.parse(json) as { source?: unknown } | null)?.source)
  return source && writeSourceTag(source)
}

// Everything the course ever had, retired lessons and cards included (see withoutRetired).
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
          part: true,
          promise: true,
          next: true,
          sourceKey: true,
          retiredAt: true,
          exercises: {
            orderBy: { id: 'asc' },
            select: {
              id: true,
              title: true,
              type: true,
              cardKind: true,
              description: true,
              initialFen: true,
              retiredAt: true,
              challenges: true,
              moves: {
                orderBy: { id: 'asc' },
                select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, coachInsights: true, visualMarkers: true, alternatives: true, share: true },
              },
            },
          },
        },
      },
    },
  })
}

// One transaction: an exercise is never left without its moves, and the release says what is live.
// `current` is the course as it is, kept as the first release of a course that has none.
export async function applyInPlaceUpdate(prisma: PrismaService, plan: InPlacePlan, release: { pgn: string; current: string }): Promise<void> {
  if (isEmptyPlan(plan)) return
  await prisma.$transaction(
    async (tx) => {
      const nextId = orderedIds()
      const now = new Date()
      for (const { lessonId, after } of plan.lessons) await tx.lesson.update({ where: { id: lessonId }, data: { ...after, next: jsonOrNull(after.next), retiredAt: null } })
      await insertContent(tx, plan.openingId, { lessons: plan.newLessons, exercises: plan.newExercises }, nextId)
      for (const { exerciseId, lessonId, newLesson, cardKind } of plan.placements) {
        const lesson = lessonId
          ? { id: lessonId }
          : { openingId_sourceKey: { openingId: plan.openingId, sourceKey: plan.newLessons[newLesson!].sourceKey } }
        await tx.exercise.update({ where: { id: exerciseId }, data: { lesson: { connect: lesson }, cardKind, retiredAt: null } })
      }

      const moves: Prisma.MoveCreateManyInput[] = []
      for (const { exerciseId, data } of plan.exercises) {
        const { title, description, initialFen, challenges } = data
        await tx.exercise.update({ where: { id: exerciseId }, data: { title, description, initialFen, challenges: jsonOrNull(challenges) } })
        await tx.move.deleteMany({ where: { exerciseId } })
        collectMoves(data.moves, exerciseId, null, moves, nextId)
      }
      if (moves.length > 0) await tx.move.createMany({ data: moves })

      for (const { exerciseId, heir } of plan.retiredExercises) if (heir) await shareReviews(tx, exerciseId, heir.exerciseId)
      await tx.exercise.updateMany({ where: { id: { in: plan.retiredExercises.map((e) => e.exerciseId) } }, data: { retiredAt: now } })
      await tx.lesson.updateMany({ where: { id: { in: plan.retiredLessons.map((l) => l.lessonId) } }, data: { retiredAt: now } })
      await tx.lesson.updateMany({ where: { id: { in: plan.lineChanges.map((l) => l.lessonId) } }, data: { lineChangedAt: now } })
      await recordRelease(tx, plan.openingId, release)
    },
    { timeout: 120_000 },
  )
}

async function recordRelease(tx: Prisma.TransactionClient, openingId: string, { pgn, current }: { pgn: string; current: string }): Promise<void> {
  const last = await tx.courseRelease.findFirst({ where: { openingId }, orderBy: { number: 'desc' }, select: { number: true } })
  const pgns = last ? [pgn] : [current, pgn]
  await tx.courseRelease.createMany({ data: pgns.map((text, i) => ({ openingId, number: (last?.number ?? 0) + 1 + i, pgn: text })) })
}

// Whoever has a review on the card that leaves gets it on the one that stays, unless that one
// comes back sooner. The row of the retired card is kept as it is.
async function shareReviews(tx: Prisma.TransactionClient, from: string, heir: string): Promise<void> {
  const rows = await tx.userProgress.findMany({ where: { exerciseId: { in: [from, heir] } } })
  for (const { userId, easinessFactor, interval, repetitions, nextReview, rank } of rows.filter((r) => r.exerciseId === from)) {
    const own = rows.find((r) => r.exerciseId === heir && r.userId === userId)
    if (own && own.nextReview <= nextReview) continue
    const review = { easinessFactor, interval, repetitions, nextReview, rank }
    await tx.userProgress.upsert({
      where: { userId_exerciseId: { userId, exerciseId: heir } },
      create: { ...review, userId, exerciseId: heir },
      update: review,
    })
  }
}
