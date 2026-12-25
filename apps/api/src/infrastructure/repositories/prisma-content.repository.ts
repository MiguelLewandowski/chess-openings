import { randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { PrismaService } from '../prisma.service'
import type { IContentRepository, IngestExerciseData, IngestLessonData, IngestStudyData, IngestMoveNode, StudyIdentity } from '@chess-openings/domain'

@Injectable()
export class PrismaContentRepository implements IContentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async countProgress(study: StudyIdentity): Promise<number> {
    const opening = await this.prisma.opening.findUnique({ where: openingKey(study), select: { id: true } })
    if (!opening) return 0
    return this.prisma.userProgress.count({ where: { exercise: { lesson: { openingId: opening.id } } } })
  }

  // One transaction: a re-import replaces the opening's lessons, and a failure halfway
  // must not leave the opening with none.
  async upsertStudy(data: IngestStudyData): Promise<{ id: string; name: string }> {
    return this.prisma.$transaction(
      async (tx) => {
        // A new path takes the state of the course it joins; a course already there keeps its own.
        const sister = data.family
          ? await tx.opening.findFirst({ where: { family: data.family }, select: { accessMode: true, freeLessonCount: true, status: true, previewKey: true } })
          : null
        const authored = data.authored ? { accessMode: 'PAID' as const, status: 'DRAFT' as const, previewKey: randomBytes(32).toString('base64url') } : {}
        const opening = await tx.opening.upsert({
          where: openingKey(data),
          create: {
            name: data.openingName,
            slug: data.openingSlug,
            styleTags: data.styleTags,
            isTutorial: data.isTutorial,
            language: data.language,
            family: data.family,
            style: data.style,
            ...(sister ?? authored),
          },
          update: {
            name: data.openingName,
            slug: data.openingSlug,
            styleTags: data.styleTags,
            isTutorial: data.isTutorial,
            language: data.language,
            family: data.family,
            style: data.style,
          },
        })

        // Re-importing an opening (e.g. after reviewing it on Lichess) replaces its lessons
        // instead of appending a second copy. Cascades remove their exercises, moves and the
        // students' progress on them.
        const videos = await tx.lesson.findMany({
          where: { openingId: opening.id, videoUrl: { not: null }, retiredAt: null },
          select: { sourceKey: true, title: true, videoUrl: true },
        })
        await tx.lesson.deleteMany({ where: { openingId: opening.id } })

        await insertContent(tx, opening.id, { lessons: data.lessons }, orderedIds())
        // The videos are not in the PGN: each follows its lesson, by key or, without one, by title.
        for (const { sourceKey, title, videoUrl } of videos) {
          const { count } = await tx.lesson.updateMany({ where: { openingId: opening.id, sourceKey }, data: { videoUrl } })
          if (count === 0) await tx.lesson.updateMany({ where: { openingId: opening.id, title }, data: { videoUrl } })
        }

        return { id: opening.id, name: opening.name }
      },
      { timeout: 120_000 },
    )
  }
}

// A path of a family is found by family and style, so each path keeps its own lessons and a
// re-import of one never touches its sisters.
function openingKey({ family, style, openingSlug }: StudyIdentity): Prisma.OpeningWhereUniqueInput {
  return family && style ? { family_style: { family, style } } : { slug: openingSlug }
}

// New lessons, and new exercises in lessons that exist. Ids are made here so everything goes in
// three bulk inserts. One insert per move is a round trip each, and against a remote database
// (production) a study of 15 lessons outlived the transaction timeout.
export async function insertContent(
  tx: Prisma.TransactionClient,
  openingId: string,
  content: { lessons: IngestLessonData[]; exercises?: { lessonId: string; data: IngestExerciseData }[] },
  nextId: () => string,
): Promise<void> {
  const lessons: Prisma.LessonCreateManyInput[] = []
  const exercises: Prisma.ExerciseCreateManyInput[] = []
  const moves: Prisma.MoveCreateManyInput[] = []
  const addExercise = (lessonId: string, { title, type, cardKind, description, initialFen, challenges, moves: tree }: IngestExerciseData) => {
    const id = nextId()
    exercises.push({ id, title, type, cardKind, description, initialFen, lessonId, challenges: challenges ? JSON.parse(JSON.stringify(challenges)) : undefined })
    collectMoves(tree, id, null, moves, nextId)
  }
  for (const { sourceKey, title, order, branch, quickStart, part, promise, next, exercises: own } of content.lessons) {
    const id = nextId()
    lessons.push({ id, sourceKey, title, order, branch, quickStart, part, promise: promise ?? null, next: next ? JSON.parse(JSON.stringify(next)) : undefined, openingId })
    for (const exercise of own) addExercise(id, exercise)
  }
  for (const { lessonId, data } of content.exercises ?? []) addExercise(lessonId, data)
  await tx.lesson.createMany({ data: lessons })
  await tx.exercise.createMany({ data: exercises })
  // Parents come before their children in the list, so each row's parent already exists.
  await tx.move.createMany({ data: moves })
}

export function collectMoves(
  nodes: IngestMoveNode[],
  exerciseId: string,
  parentId: string | null,
  out: Prisma.MoveCreateManyInput[],
  nextId: () => string,
): void {
  for (const node of nodes) {
    const id = nextId()
    out.push({
      id,
      san: node.san,
      fen: node.fen,
      absoluteCp: node.absoluteCp ?? null,
      complexity: node.complexity ?? 'BAIXA',
      isOpponentResponse: node.isOpponentResponse,
      coachInsights: node.coachInsights ? JSON.parse(JSON.stringify(node.coachInsights)) : undefined,
      visualMarkers: node.visualMarkers ? JSON.parse(JSON.stringify(node.visualMarkers)) : undefined,
      alternatives: node.alternatives ? JSON.parse(JSON.stringify(node.alternatives)) : undefined,
      share: node.share ?? null,
      exerciseId,
      parentId,
    })
    collectMoves(node.children, exerciseId, id, out, nextId)
  }
}

// The lesson endpoint orders exercises and sibling moves by id (the main line is the first
// child), which works because cuids grow in creation order. Ids made here keep that: one
// timestamp per import plus a counter, so they sort in the order they are handed out.
export function orderedIds(): () => string {
  const stamp = Date.now().toString(36).padStart(9, '0')
  const salt = randomBytes(4).toString('hex')
  let seq = 0
  return () => `c${stamp}${(seq++).toString(36).padStart(6, '0')}${salt}`
}
