// Fills Move.alternatives of the opening courses already in the database: which other moves are
// as good as the course's (playing one is not a mistake) and which popular ones lose a pawn or
// more. It reads measurements made offline (engine and real games) and writes only that column,
// so lessons, exercises and the students' progress keep their ids. Safe to run again.
//
//   pnpm lessons:alternatives <alternativas.json>                  (dry run)
//   pnpm lessons:alternatives <alternativas.json> --apply
//   pnpm lessons:alternatives <alternativas.json> --slug sistema-londres [--apply]
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { applyAlternatives, planAlternatives, type MeasuredPosition } from '../src/infrastructure/repositories/alternatives-backfill'

const USAGE = 'Uso: pnpm lessons:alternatives <alternativas.json> [--slug <slug do curso>] [--apply]'

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: 'boolean', default: false }, slug: { type: 'string' } },
  })
  if (positionals.length !== 1) {
    console.log(USAGE)
    process.exit(1)
  }
  const positions = JSON.parse(readFileSync(resolve(positionals[0]), 'utf8')) as MeasuredPosition[]

  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}  ${values.apply ? 'APPLY (grava)' : 'dry-run (não grava)'}`)
  console.log(`Posições medidas: ${positions.length}\n`)

  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    const plans = await planAlternatives(prisma, positions, values.slug)
    for (const plan of plans) {
      console.log(`${plan.course}: ${plan.changes.length} lance(s) a gravar; ${plan.filled} com alternativas, ${plan.unmeasured} sem medida`)
    }
    if (!values.apply) {
      console.log('\nDry-run: nada gravado. Rode de novo com --apply para gravar.')
      return
    }
    const progressBefore = await prisma.userProgress.count()
    await applyAlternatives(prisma, plans)
    const left = (await planAlternatives(prisma, positions, values.slug)).reduce((n, p) => n + p.changes.length, 0)
    const progressAfter = await prisma.userProgress.count()
    console.log(`\nGravado. Faltando: ${left}. UserProgress: ${progressBefore} antes, ${progressAfter} depois.`)
    if (left > 0) process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
