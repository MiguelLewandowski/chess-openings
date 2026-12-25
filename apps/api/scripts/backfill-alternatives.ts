// Fills Move.alternatives and Move.share of the courses already in the database: which other
// moves are as good as the course's (playing one is not a mistake), which popular ones are worse and
// what punishes them, and how often each move is played. It reads measurements made offline
// (pnpm lessons:measure) and writes only those two columns, so lessons, exercises and the students'
// progress keep their ids. Safe to run again. A tutorial is only touched when named by --slug.
//
//   pnpm lessons:alternatives <medidas.json>                  (dry run)
//   pnpm lessons:alternatives <medidas.json> --lances         (dry run, move by move)
//   pnpm lessons:alternatives <medidas.json> [--slug sistema-londres] --apply
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { popularMistakes } from '@chess-openings/domain'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { applyAlternatives, planAlternatives, type AlternativesChange, type MeasuredPosition } from '../src/infrastructure/repositories/alternatives-backfill'

const USAGE = 'Uso: pnpm lessons:alternatives <medidas.json> [--slug <slug do curso>] [--lances] [--apply]'

function describe({ label, alternatives, share }: AlternativesChange): string {
  const mistakes = alternatives ? popularMistakes(alternatives).map((m) => `${m.san} (-${m.loss}): ${m.line.join(' ')}`) : []
  const also = alternatives?.also.map((m) => m.san) ?? []
  return [
    `  ${label}: ${share === null ? 'sem frequência' : `${Math.round(share * 100)}% jogam`}`,
    ...(also.length > 0 ? [`também serve ${also.join(', ')}`] : []),
    ...(mistakes.length > 0 ? [`erros ${mistakes.join('; ')}`] : []),
  ].join(' | ')
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: 'boolean', default: false }, lances: { type: 'boolean', default: false }, slug: { type: 'string' } },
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
      console.log(
        `${plan.course}: ${plan.changes.length} lance(s) a gravar; aluno: ${plan.measured} com medida, ${plan.unmeasured} sem, ` +
          `${plan.newSlips} erro(s) pequeno(s) novo(s); adversário: ${plan.repliesWithShare} com frequência, ${plan.repliesWithout} sem`,
      )
      if (values.lances) for (const change of plan.changes) console.log(describe(change))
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
