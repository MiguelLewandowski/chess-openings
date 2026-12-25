import { Test, type TestingModuleBuilder } from '@nestjs/testing'
import type { INestApplication } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { ThrottlerGuard } from '@nestjs/throttler'
import { AppModule } from '../src/app.module'
import { CatalogCache } from '../src/infrastructure/catalog.cache'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { APP_OPTIONS, configureApp } from '../src/common/configure-app'

export interface TestContext {
  app: INestApplication
  prisma: PrismaService
}

// `configure` swaps providers (e.g. the game sources, so no test calls Lichess or Chess.com).
export async function createTestApp(
  configure: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
  { rateLimit = false }: { rateLimit?: boolean } = {},
): Promise<TestContext> {
  // The suite hits /auth/login and /auth/register far more than 5 times a minute from a
  // single address. Rate limiting is production behaviour, not what these tests assert.
  // overrideGuard(ThrottlerGuard) does not work here: the guard is registered under the
  // APP_GUARD token, which the override never matches, so the prototype is stubbed instead.
  // The rate-limit suite passes `rateLimit: true` to keep the real guard.
  if (!rateLimit) jest.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true)

  // The suites write courses straight to the database, which the catalog kept in memory would not
  // see: here it keeps nothing. Its own suite puts the real one back.
  const builder = Test.createTestingModule({ imports: [AppModule] }).overrideProvider(CatalogCache).useValue(new CatalogCache(0))
  const moduleRef = await configure(builder).compile()

  const app = moduleRef.createNestApplication<NestExpressApplication>(APP_OPTIONS)
  // Same setup as production (main.ts), so the suites assert what the web receives.
  configureApp(app)
  await app.init()

  const prisma = app.get(PrismaService)
  return { app, prisma }
}

export async function resetDatabase(prisma: PrismaService): Promise<void> {
  // Last line of defence: whatever the configuration says, never truncate a database that
  // is not a test one. Running the suite against the dev database once wiped real data.
  const [{ current_database: database }] = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`
  if (!database.endsWith('_test')) {
    throw new Error(`Refusing to reset "${database}": the e2e suite only runs against a *_test database.`)
  }

  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "UserProgress", "Move", "Exercise", "Lesson", "Opening", "User", "CourseRequest", "ProductEvent", "VisitorSalt", "Puzzle", "CourseOffer", "CourseProduct", "CourseSale", "CoursePrice", "CoursePurchase", "CourseAssistant", "LessonEngineNote", "LectureExcerpt", "AssistantQuestion", "AppError", "PositionFrequency", "PositionAnswer" RESTART IDENTITY CASCADE',
  )
}
