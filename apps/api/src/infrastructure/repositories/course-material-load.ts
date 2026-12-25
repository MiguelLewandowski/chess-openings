import type { Prisma } from '@prisma/client'
import type { MaterialExcerpt, ReadNotes } from '../assistant/course-material'
import type { PrismaService } from '../prisma.service'

type Notes = ReadNotes['notes']

export interface MaterialPlan {
  created: number
  updated: number
  // In the database and no longer in the file.
  removed: number
  newPositions: number
  knownPositions: number
}

export async function planMaterial(prisma: PrismaService, course: string, excerpts: MaterialExcerpt[], notes: Notes): Promise<MaterialPlan> {
  const [stored, knownPositions] = await Promise.all([
    prisma.lectureExcerpt.findMany({ where: { course }, select: { key: true } }),
    prisma.lessonEngineNote.count({ where: { position: { in: notes.map((note) => note.position) } } }),
  ])
  const before = new Set(stored.map((excerpt) => excerpt.key))
  const updated = excerpts.filter((excerpt) => before.has(excerpt.key)).length
  return { created: excerpts.length - updated, updated, removed: before.size - updated, newPositions: notes.length - knownPositions, knownPositions }
}

// The file is the whole truth about the course's classes. An excerpt keeps its id, so the questions
// already answered with it still point to it.
export async function applyMaterial(prisma: PrismaService, course: string, excerpts: MaterialExcerpt[], notes: Notes): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.lectureExcerpt.deleteMany({ where: { course, key: { notIn: excerpts.map((excerpt) => excerpt.key) } } })
      for (const { key, ...data } of excerpts) {
        await tx.lectureExcerpt.upsert({ where: { course_key: { course, key } }, create: { course, key, ...data }, update: data })
      }
      for (const { position, lines } of notes) {
        const json = lines as unknown as Prisma.InputJsonValue
        await tx.lessonEngineNote.upsert({ where: { position }, create: { position, lines: json }, update: { lines: json } })
      }
    },
    { timeout: 300_000 },
  )
}
