// Brings the tutorial already in the database up to a revised PGN WITHOUT re-importing it.
// `pnpm lessons:import ... --tutorial` replaces the lessons, and the cascade deletes the
// students' progress on them; this keeps every Lesson and Exercise id and only rewrites the
// exercises whose content changed (fields + move tree). Safe to run again: a second --apply
// finds nothing to do.
//
//   pnpm lessons:update-tutorial                                   (dry run: only shows the diff)
//   pnpm lessons:update-tutorial content/primeiros-passos.pgn --apply
//
// Aborts without writing when the lessons or exercises no longer pair up one to one.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { IngestStudy, type IContentRepository, type IEngineService, type IngestStudyData } from '@chess-openings/domain'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { EngineService } from '../src/infrastructure/services/engine.service'
import {
  StructureMismatchError,
  applyInPlaceUpdate,
  loadStoredOpening,
  planInPlaceUpdate,
  type InPlacePlan,
} from '../src/infrastructure/repositories/content-in-place'

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { apply: { type: 'boolean', default: false } },
  })
  const file = positionals[0] ?? 'content/primeiros-passos.pgn'
  const apply = values.apply

  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}`)
  console.log(`PGN: ${file}  Modo: ${apply ? 'APPLY (grava)' : 'dry-run (não grava)'}\n`)

  // The engine only fills absoluteCp of the moves that get rewritten, so the dry run skips it.
  const next = await parseStudy(readFileSync(resolve(file), 'utf8').trim(), apply ? new EngineService() : { getEvaluationsBatch: async () => ({}) })

  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    const stored = await loadStoredOpening(prisma, next.openingSlug)
    if (!stored) throw new Error(`Nenhuma abertura com slug "${next.openingSlug}" no banco. Use o import normal.`)
    if (!stored.isTutorial) throw new Error(`"${stored.name}" não é tutorial; este script só atualiza o tutorial.`)

    const plan = planInPlaceUpdate(stored, next)
    const progressBefore = await progressSnapshot(prisma, stored.id)
    printPlan(stored.name, plan)
    console.log(`\nProgresso no curso: ${progressBefore.count} UserProgress, ${progressBefore.submissions} PracticeSubmission`)

    if (plan.exercises.length === 0 && plan.branches.length === 0) {
      console.log('\nNada a gravar: o banco já bate com o PGN.')
      return
    }
    if (!apply) {
      console.log('\nDry-run: nada gravado. Rode de novo com --apply para gravar.')
      return
    }
    await applyInPlaceUpdate(prisma, plan)

    const after = await loadStoredOpening(prisma, next.openingSlug)
    const leftover = after ? planInPlaceUpdate(after, next) : null
    const progressAfter = await progressSnapshot(prisma, stored.id)
    const sameProgress = progressAfter.ids === progressBefore.ids && progressAfter.submissions === progressBefore.submissions
    console.log(`\nGravado. Depois: ${progressAfter.count} UserProgress, ${progressAfter.submissions} PracticeSubmission (${sameProgress ? 'iguais a antes' : 'DIFERENTES de antes'})`)
    console.log(`Conferência: ${leftover && leftover.exercises.length === 0 && leftover.branches.length === 0 ? 'o banco já bate com o PGN' : 'AINDA HÁ DIFERENÇAS'}`)
    if (!sameProgress || !leftover || leftover.exercises.length > 0) process.exit(1)
  } catch (error) {
    if (error instanceof StructureMismatchError) {
      console.error(`${error.message}\n${error.problems.map((p) => `  - ${p}`).join('\n')}`)
      process.exit(1)
    }
    throw error
  } finally {
    await prisma.$disconnect()
  }
}

// The real IngestStudy (same parser, grouping and move mapping as the import), with a
// repository that captures the result instead of saving it.
async function parseStudy(pgn: string, engine: IEngineService): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = {
    upsertStudy: async (data) => {
      captured.push(data)
      return { id: 'in-place', name: data.openingName }
    },
  }
  const noCoach = { generateExplanationsBatch: async () => ({}) }
  await new IngestStudy(new PgnParserService(), engine, noCoach, repo).execute(pgn, { useAuthorComments: true, tutorial: true })
  return captured[0]
}

async function progressSnapshot(prisma: PrismaService, openingId: string): Promise<{ count: number; ids: string; submissions: number }> {
  const where = { exercise: { lesson: { openingId } } }
  const rows = await prisma.userProgress.findMany({ where, select: { id: true, exerciseId: true }, orderBy: { id: 'asc' } })
  const submissions = await prisma.practiceSubmission.count({ where })
  return { count: rows.length, ids: rows.map((r) => `${r.id}:${r.exerciseId}`).join(','), submissions }
}

function printPlan(name: string, plan: InPlacePlan): void {
  console.log(`${name}: ${plan.exercises.length} exercício(s) a atualizar, ${plan.unchanged} sem mudança`)
  for (const change of plan.exercises) {
    const { before, after } = change
    console.log(`\n• ${change.label}  [${change.exerciseId}]`)
    if (before.title !== after.title) console.log(`    título: "${before.title}" → "${after.title}"`)
    if (before.initialFen !== after.initialFen) console.log(`    FEN: ${before.initialFen} → ${after.initialFen}`)
    if (before.description !== after.description) console.log(`    descrição: "${before.description ?? ''}" → "${after.description ?? ''}"`)
    console.log(`    lances: ${before.moveCount} → ${after.moveCount}`)
    const lineBefore = before.mainLine.join(' ')
    const lineAfter = after.mainLine.join(' ')
    console.log(lineBefore === lineAfter ? `    linha: ${lineAfter}` : `    linha: ${lineBefore} → ${lineAfter}`)
    for (const c of change.comments) {
      console.log(`    comentário em ${c.at}:\n      - ${c.before ?? '(nenhum)'}\n      + ${c.after ?? '(nenhum)'}`)
    }
  }
  for (const b of plan.branches) console.log(`\n• ${b.title}: ramo ${b.before ?? '(nenhum)'} → ${b.after ?? '(nenhum)'}`)
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
