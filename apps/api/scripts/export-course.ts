// Writes the PGN of a course as the database has it (read only). Use it before correcting a
// published course: the file imports back to the same content.
//
//   pnpm lessons:export <slug> <arquivo.pgn>
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import { loadStoredOpening, withoutRetired } from '../src/infrastructure/repositories/content-in-place'

async function main(): Promise<void> {
  const [slug, out] = process.argv.slice(2)
  if (!slug || !out) {
    console.log('Uso: pnpm lessons:export <slug do curso> <arquivo.pgn>')
    process.exit(1)
  }
  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    const stored = await loadStoredOpening(prisma, slug)
    if (!stored) throw new Error(`Nenhum curso com slug "${slug}" no banco.`)
    const file = resolve(out)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, writeCoursePgn(stored), 'utf8')
    console.log(`${stored.name}: ${withoutRetired(stored).lessons.length} lições gravadas em ${file}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
