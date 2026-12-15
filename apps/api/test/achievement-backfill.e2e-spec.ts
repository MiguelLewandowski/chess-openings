import { readFileSync } from 'fs'
import { resolve } from 'path'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { createTestApp, resetDatabase, type TestContext } from './setup-app'

// The backfill migration, run on a known set of old students: it must unlock what they had
// reached, nothing else, and running it twice changes nothing.
const BACKFILL = resolve(__dirname, '../../../prisma/migrations/20261215210010_conquistas_retroativas/migration.sql')

async function runBackfill(prisma: PrismaService) {
  const statements = readFileSync(BACKFILL, 'utf8')
    .split(/;\s*$/m)
    .map((s) => s.replace(/^--.*$/gm, '').trim())
    .filter(Boolean)
  for (const sql of statements) await prisma.$executeRawUnsafe(sql)
}

describe('Achievement backfill migration (e2e)', () => {
  let ctx: TestContext

  beforeAll(async () => {
    ctx = await createTestApp()
  })

  beforeEach(() => resetDatabase(ctx.prisma))

  afterAll(() => ctx.app.close())

  it('unlocks what old students had reached, once, and nothing they had not', async () => {
    const opening = await ctx.prisma.opening.create({
      data: {
        name: 'Italian Game',
        slug: 'italian-game',
        styleTags: [],
        lessons: { create: { title: 'Giuoco Piano', order: 1, exercises: { create: { title: 'Practice', type: 'PRACTICE' } } } },
      },
      include: { lessons: { include: { exercises: true } } },
    })
    const exerciseId = opening.lessons[0].exercises[0].id
    const veteran = await ctx.prisma.user.create({ data: { email: 'veteran@example.com', xp: 1200, streak: 8 } })
    const newcomer = await ctx.prisma.user.create({ data: { email: 'newcomer@example.com', xp: 20, streak: 1 } })
    await ctx.prisma.userProgress.create({ data: { userId: veteran.id, exerciseId } })
    await ctx.prisma.practiceSubmission.create({ data: { userId: veteran.id, attemptId: 'a1', exerciseId, quality: 5, xpEarned: 15 } })

    await runBackfill(ctx.prisma)
    await runBackfill(ctx.prisma)

    const keys = async (userId: string) =>
      (await ctx.prisma.userAchievement.findMany({ where: { userId }, select: { key: true } })).map((a) => a.key).sort()
    expect(await keys(veteran.id)).toEqual(['course-finished', 'first-lesson', 'level-5', 'perfect-run', 'streak-3', 'streak-7'])
    expect(await keys(newcomer.id)).toEqual([])
  })
})
