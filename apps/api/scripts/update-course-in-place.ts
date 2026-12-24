// Brings a course already in the database up to a revised PGN WITHOUT re-importing it.
// `pnpm lessons:import` replaces the lessons, and the cascade deletes the students' progress
// on them; this keeps every Lesson and Exercise id. Two modes:
//
//   (default) tree:  rewrites the exercises whose content changed (fields + move tree). For a
//                    fix that changes positions or moves, e.g. the "Primeiros passos" tutorial.
//   --texto          text only: updates comments and arrows of the moves (and the title and
//                    description of the exercises) in place, keeping even the Move ids. Aborts
//                    if any move differs; then the fix needs the tree mode.
//
//   pnpm lessons:update-in-place content/primeiros-passos.pgn                     (dry run)
//   pnpm lessons:update-in-place content/primeiros-passos.pgn --apply
//   pnpm lessons:update-in-place out/lesson-author/francesa.pgn --slug defesa-francesa --texto [--apply]
//
// Dry run by default (shows the diff, writes nothing). Aborts without writing when lessons or
// exercises no longer pair up one to one. Safe to run again: a second --apply finds nothing.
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
  applyTextUpdate,
  loadStoredOpening,
  planInPlaceUpdate,
  planTextUpdate,
  type InPlacePlan,
  type StoredOpening,
  type TextPlan,
} from '../src/infrastructure/repositories/content-in-place'

const USAGE = `Uso: pnpm lessons:update-in-place <arquivo.pgn> [--slug <slug do curso>] [--texto] [--apply]

  --slug    curso a atualizar (padrão: o slug que o import daria ao PGN; um caminho de família,
            como defesa-francesa-equilibrado, precisa ser informado)
  --texto   só texto: comentários, setas, título e descrição; mantém até os ids dos lances
  --apply   grava (sem ele, só mostra o diff)`

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: 'boolean', default: false },
      texto: { type: 'boolean', default: false },
      slug: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length !== 1) {
    console.log(USAGE)
    process.exit(values.help ? 0 : 1)
  }
  const file = positionals[0]
  const { apply, texto } = values

  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}`)
  console.log(`PGN: ${file}  Modo: ${texto ? 'texto' : 'árvore'}, ${apply ? 'APPLY (grava)' : 'dry-run (não grava)'}\n`)

  // The engine only fills absoluteCp of the moves the tree mode rewrites, so the dry run and
  // the text mode skip it.
  const engine: IEngineService = apply && !texto ? new EngineService() : { getEvaluationsBatch: async () => ({}) }
  const next = await parseStudy(readFileSync(resolve(file), 'utf8').trim(), engine)
  const slug = values.slug ?? next.openingSlug

  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    const stored = await loadStoredOpening(prisma, slug)
    if (!stored) throw new Error(`Nenhum curso com slug "${slug}" no banco. Confira o --slug.`)
    console.log(`Curso: ${stored.name} (${stored.slug}${stored.isTutorial ? ', tutorial' : ''})`)

    const plan = texto ? planTextUpdate(stored, next) : planInPlaceUpdate(stored, next)
    const progressBefore = await progressSnapshot(prisma, stored.id)
    if (texto) printTextPlan(plan as TextPlan)
    else printTreePlan(plan as InPlacePlan)
    console.log(`\nProgresso no curso: ${progressBefore.count} UserProgress, ${progressBefore.submissions} PracticeSubmission`)

    if (isEmpty(plan)) {
      console.log('\nNada a gravar: o banco já bate com o PGN.')
      return
    }
    if (!apply) {
      console.log('\nDry-run: nada gravado. Rode de novo com --apply para gravar.')
      return
    }
    if (texto) await applyTextUpdate(prisma, plan as TextPlan)
    else await applyInPlaceUpdate(prisma, plan as InPlacePlan)

    const after = (await loadStoredOpening(prisma, slug)) as StoredOpening
    const leftover = texto ? planTextUpdate(after, next) : planInPlaceUpdate(after, next)
    const progressAfter = await progressSnapshot(prisma, stored.id)
    const sameProgress = progressAfter.ids === progressBefore.ids && progressAfter.submissions === progressBefore.submissions
    console.log(`\nGravado. Depois: ${progressAfter.count} UserProgress, ${progressAfter.submissions} PracticeSubmission (${sameProgress ? 'iguais a antes' : 'DIFERENTES de antes'})`)
    console.log(`Conferência: ${isEmpty(leftover) ? 'o banco já bate com o PGN' : 'AINDA HÁ DIFERENÇAS'}`)
    if (!sameProgress || !isEmpty(leftover)) process.exit(1)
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

const isEmpty = (plan: InPlacePlan | TextPlan): boolean =>
  'moves' in plan ? plan.moves.length === 0 && plan.exercises.length === 0 : plan.exercises.length === 0 && plan.branches.length === 0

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
  await new IngestStudy(new PgnParserService(), engine, noCoach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

async function progressSnapshot(prisma: PrismaService, openingId: string): Promise<{ count: number; ids: string; submissions: number }> {
  const where = { exercise: { lesson: { openingId } } }
  const rows = await prisma.userProgress.findMany({ where, select: { id: true, exerciseId: true }, orderBy: { id: 'asc' } })
  const submissions = await prisma.practiceSubmission.count({ where })
  return { count: rows.length, ids: rows.map((r) => `${r.id}:${r.exerciseId}`).join(','), submissions }
}

function printTreePlan(plan: InPlacePlan): void {
  console.log(`${plan.exercises.length} exercício(s) a atualizar, ${plan.unchanged} sem mudança`)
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
    console.log(`    lances com alternativas: ${change.alternatives.before} → ${change.alternatives.after}`)
    for (const c of change.comments) {
      console.log(`    comentário em ${c.at}:\n      - ${c.before ?? '(nenhum)'}\n      + ${c.after ?? '(nenhum)'}`)
    }
  }
  for (const b of plan.branches) console.log(`\n• ${b.title}: ramo ${b.before ?? '(nenhum)'} → ${b.after ?? '(nenhum)'}`)
}

function printTextPlan(plan: TextPlan): void {
  console.log(`${plan.moves.length} lance(s) e ${plan.exercises.length} exercício(s) com texto a atualizar`)
  for (const change of plan.exercises) {
    console.log(`\n• ${change.label}  [${change.exerciseId}]`)
    if (change.before.title !== change.after.title) console.log(`    título: "${change.before.title}" → "${change.after.title}"`)
    if (change.before.description !== change.after.description) {
      console.log(`    descrição:\n      - ${change.before.description ?? '(nenhuma)'}\n      + ${change.after.description ?? '(nenhuma)'}`)
    }
  }
  for (const change of plan.moves) {
    console.log(`\n• ${change.label} › ${change.at}  [${change.moveId}]`)
    if (change.before.comment !== change.after.comment) {
      console.log(`    comentário:\n      - ${change.before.comment ?? '(nenhum)'}\n      + ${change.after.comment ?? '(nenhum)'}`)
    }
    if (change.before.visualMarkers !== change.after.visualMarkers) {
      console.log(`    setas/círculos: ${change.before.visualMarkers} → ${change.after.visualMarkers}`)
    }
    if (change.before.alternatives !== change.after.alternatives) {
      console.log(`    outros lances: ${change.before.alternatives} → ${change.after.alternatives}`)
    }
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
