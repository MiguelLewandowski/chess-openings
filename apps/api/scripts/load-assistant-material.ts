// Loads what the course assistant answers from: the teacher's classes, cut in excerpts, and the
// engine's notes. It writes only those two tables and never turns the assistant on. The excerpts of
// the file replace the course's; the notes are added to the ones already there. Safe to run again.
//
//   pnpm assistant:load <slug> --trechos <arquivo.jsonl> --motor <arquivo.json>            (dry run)
//   pnpm assistant:load <slug> --trechos <arquivo.jsonl> --motor <arquivo.json> --apply
//
// The files hold somebody's classes: they stay out of the repository.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { readExcerpts, readNotes } from '../src/infrastructure/assistant/course-material'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { applyMaterial, planMaterial } from '../src/infrastructure/repositories/course-material-load'
import { courseWhere } from '../src/infrastructure/repositories/prisma-course-access.repository'

const USAGE = 'Uso: pnpm assistant:load <slug do curso> --trechos <arquivo.jsonl> --motor <arquivo.json> [--apply]'
const PROBLEMS_SHOWN = 20

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: 'boolean', default: false }, trechos: { type: 'string' }, motor: { type: 'string' } },
  })
  const [course] = positionals
  if (positionals.length !== 1 || !values.trechos || !values.motor) {
    console.log(USAGE)
    process.exit(1)
  }
  const { excerpts, skipped, problems } = readExcerpts(readFileSync(resolve(values.trechos), 'utf8'))
  const engine = readNotes(readFileSync(resolve(values.motor), 'utf8'))

  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}  ${values.apply ? 'APPLY (grava)' : 'dry-run (não grava)'}`)
  console.log(`Arquivos: ${excerpts.length} trecho(s), ${skipped} fora por "skip", ${engine.notes.length} posição(ões) do motor`)

  const wrong = [...problems, ...engine.problems]
  if (wrong.length > 0) {
    console.error(`\n${wrong.length} problema(s); nada gravado:\n${wrong.slice(0, PROBLEMS_SHOWN).join('\n')}`)
    process.exit(1)
  }

  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    if ((await prisma.opening.count({ where: courseWhere(course) })) === 0) {
      console.error(`Não há curso "${course}" neste banco.`)
      process.exit(1)
    }
    const plan = await planMaterial(prisma, course, excerpts, engine.notes)
    console.log(`Trechos: ${plan.created} novo(s), ${plan.updated} regravado(s), ${plan.removed} a tirar. Motor: ${plan.newPositions} nova(s), ${plan.knownPositions} regravada(s).`)
    if (!values.apply) {
      console.log('\nDry-run: nada gravado. Rode de novo com --apply para gravar.')
      return
    }
    await applyMaterial(prisma, course, excerpts, engine.notes)
    console.log(`\nGravado: ${await prisma.lectureExcerpt.count({ where: { course } })} trecho(s) no curso. O assistente continua como estava.`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
