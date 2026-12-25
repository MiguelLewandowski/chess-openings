// Brings a course already in the database up to a revised PGN WITHOUT re-importing it.
// `pnpm lessons:import` replaces the lessons, and the cascade deletes the students' progress
// on them; this keeps every Lesson and Exercise id. Two modes:
//
//   (default) tree:  lessons and cards may be new, renamed, moved or gone, and the exercises whose
//                    content changed are rewritten. A lesson is recognised by its key
//                    ([LessonKey], written by lessons:export), title or moves; a card, by its
//                    position. What left the course is hidden, never deleted: the progress on it
//                    stays, and comes back with it.
//   --texto          text only: updates comments and arrows of the moves (and the title and
//                    description of the exercises) in place, keeping even the Move ids. Aborts
//                    if any move differs; then the fix needs the tree mode.
//
//   pnpm lessons:update-in-place content/primeiros-passos.pgn                     (dry run)
//   pnpm lessons:update-in-place content/primeiros-passos.pgn --apply
//   pnpm lessons:update-in-place out/lesson-author/francesa.pgn --slug defesa-francesa --texto [--apply]
//   pnpm lessons:update-in-place --slug defesa-francesa --versoes
//   pnpm lessons:update-in-place --slug defesa-francesa --versao 1 [--apply]      (back to a release)
//   pnpm lessons:update-in-place --fichas [--apply]        (the sheets of content/fichas: promise, cover...)
//   pnpm lessons:update-in-place --slug curso-do-professor --ficha <arquivo.json> [--apply]
//
// Dry run by default (shows the diff, writes nothing). Every --apply in the tree mode is a release
// of the course, with its PGN. Safe to run again: a second --apply finds nothing.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { IngestStudy, writeLessonNext, type IContentRepository, type EngineEvaluation, type IEngineService, type IngestStudyData } from '@chess-openings/domain'
import { SHEETS_DIR, loadCourseSheet, planCourseSheet, sheetPath, sheetSlugs, writeCourseSheet } from '../src/infrastructure/course-sheets'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { EngineService } from '../src/infrastructure/services/engine.service'
import { writeCoursePgn } from '../src/infrastructure/course-pgn'
import {
  StructureMismatchError,
  applyInPlaceUpdate,
  applyTextUpdate,
  isEmptyPlan,
  loadStoredOpening,
  planInPlaceUpdate,
  planTextUpdate,
  type InPlacePlan,
  type RetiredExercise,
  type StoredOpening,
  type TextPlan,
} from '../src/infrastructure/repositories/content-in-place'

const USAGE = `Uso: pnpm lessons:update-in-place <arquivo.pgn> [--slug <slug do curso>] [--texto] [--apply]
     pnpm lessons:update-in-place --slug <slug do curso> --versoes | --versao <n> [--apply]
     pnpm lessons:update-in-place --fichas | --slug <slug do curso> --ficha <arquivo.json> [--apply]

  --slug           curso a atualizar (padrão: o slug que o import daria ao PGN; um caminho de família,
                   como defesa-francesa-equilibrado, precisa ser informado)
  --texto          só texto: comentários, setas, título e descrição; mantém até os ids dos lances
  --aposentar <n>  confirma que n lições saem do curso (o progresso nelas fica guardado)
  --versoes        lista as publicações do curso
  --versao <n>     volta à publicação n, no lugar de um arquivo
  --fichas         grava as fichas de ${SHEETS_DIR} (promessa, para quem é, resultados, capa); não mexe nas lições
  --ficha <arq>    grava a ficha de um curso só, de qualquer arquivo
  --apply          grava (sem ele, só mostra o diff)`

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: 'boolean', default: false },
      texto: { type: 'boolean', default: false },
      slug: { type: 'string' },
      aposentar: { type: 'string' },
      versao: { type: 'string' },
      versoes: { type: 'boolean', default: false },
      fichas: { type: 'boolean', default: false },
      ficha: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  const sheets = values.fichas ? sheetSlugs().map((slug) => ({ slug, path: sheetPath(slug) })) : values.ficha && values.slug ? [{ slug: values.slug, path: values.ficha }] : null
  if (sheets && positionals.length === 0) return updateSheets(sheets, values.apply)
  const fromRelease = values.versoes || values.versao !== undefined
  if (values.help || positionals.length !== (fromRelease ? 0 : 1) || (fromRelease && !values.slug)) {
    console.log(USAGE)
    process.exit(values.help ? 0 : 1)
  }
  const { apply, texto } = values

  printTarget()
  console.log(`PGN: ${values.versao ? `versão ${values.versao} do curso` : (positionals[0] ?? '-')}  Modo: ${texto ? 'texto' : 'árvore'}, ${apply ? 'APPLY (grava)' : 'dry-run (não grava)'}\n`)

  const prisma = new PrismaService()
  await prisma.$connect()
  // The engine only fills absoluteCp of the moves the tree mode rewrites, so the dry run and
  // the text mode skip it.
  const engine: IEngineService = apply && !texto ? storedEvaluations(prisma) : { getEvaluationsBatch: async () => ({}) }

  try {
    if (values.versoes) return await printReleases(prisma, values.slug!)
    const pgn = values.versao ? await releasePgn(prisma, values.slug!, Number(values.versao)) : readFileSync(resolve(positionals[0]), 'utf8').trim()
    const next = await parseStudy(pgn, engine)
    const slug = values.slug ?? next.openingSlug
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
    else {
      const tree = plan as InPlacePlan
      if (tree.retiredLessons.length !== Number(values.aposentar ?? 0)) {
        throw new Error(`${tree.retiredLessons.length} lição(ões) saem do curso. Se é isso mesmo, rode de novo com --aposentar ${tree.retiredLessons.length}.`)
      }
      await applyInPlaceUpdate(prisma, tree, { pgn, current: writeCoursePgn(stored) })
    }

    const after = (await loadStoredOpening(prisma, slug)) as StoredOpening
    const leftover = texto ? planTextUpdate(after, next) : planInPlaceUpdate(after, next)
    const progressAfter = await progressSnapshot(prisma, stored.id)
    const retired = texto ? [] : (plan as InPlacePlan).retiredExercises
    const sameProgress = keptProgress(progressBefore, progressAfter, retired)
    console.log(`\nGravado. Depois: ${progressAfter.count} UserProgress, ${progressAfter.submissions} PracticeSubmission (${sameProgress ? 'ninguém perdeu progresso' : 'DIFERENTES do esperado'})`)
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

function printTarget(): void {
  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}`)
}

// Every file is read before anything is written: one bad sheet stops them all.
async function updateSheets(files: { slug: string; path: string }[], apply: boolean): Promise<void> {
  printTarget()
  const sheets = files.map(({ slug, path }) => ({ slug, sheet: loadCourseSheet(path) }))
  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    let pending = 0
    for (const { slug, sheet } of sheets) {
      const plan = await planCourseSheet(prisma, slug, sheet)
      if (!plan) {
        console.log(`\n• ${slug}: não está neste banco`)
        continue
      }
      if (plan.changes.length === 0) continue
      pending++
      console.log(`\n• ${slug}\n${plan.changes.map(({ column, before, after }) => `    ${column}: "${before}" → "${after}"`).join('\n')}`)
      if (apply) await writeCourseSheet(prisma, plan.openingId, sheet)
    }
    console.log(pending === 0 ? '\nNada a gravar: o banco já bate com as fichas.' : apply ? `\nGravadas ${pending} ficha(s).` : '\nDry-run: nada gravado. Rode de novo com --apply para gravar.')
  } finally {
    await prisma.$disconnect()
  }
}

const isEmpty = (plan: InPlacePlan | TextPlan): boolean => ('moves' in plan ? plan.moves.length === 0 && plan.exercises.length === 0 : isEmptyPlan(plan))

async function printReleases(prisma: PrismaService, slug: string): Promise<void> {
  const releases = await prisma.courseRelease.findMany({ where: { opening: { slug } }, orderBy: { number: 'asc' }, select: { number: true, createdAt: true, pgn: true } })
  if (releases.length === 0) console.log('Nenhuma publicação guardada: a primeira é gravada no próximo --apply.')
  for (const { number, createdAt, pgn } of releases) console.log(`  ${number}  ${createdAt.toISOString()}  ${pgn.split('[Event ').length - 1} partidas no PGN`)
}

async function releasePgn(prisma: PrismaService, slug: string, number: number): Promise<string> {
  const release = await prisma.courseRelease.findFirst({ where: { opening: { slug }, number }, select: { pgn: true } })
  if (!release) throw new Error(`O curso "${slug}" não tem a versão ${number}. Veja com --versoes.`)
  return release.pgn
}

// A rewritten move keeps the evaluation it had; the cloud is asked only about positions the
// database does not know yet.
function storedEvaluations(prisma: PrismaService): IEngineService {
  return {
    getEvaluationsBatch: async (fens, batchSize) => {
      const rows = await prisma.move.findMany({
        where: { fen: { in: fens } },
        select: { fen: true, absoluteCp: true, complexity: true },
      })
      const known: Record<string, EngineEvaluation | null> = {}
      for (const { fen, absoluteCp, complexity } of rows) {
        if (complexity) known[fen] = { cp: absoluteCp, mate: null, complexity: complexity as EngineEvaluation['complexity'] }
        else known[fen] ??= null
      }
      const unknown = fens.filter((fen) => !(fen in known))
      return { ...known, ...(unknown.length > 0 ? await new EngineService().getEvaluationsBatch(unknown, batchSize) : {}) }
    },
  }
}

// The real IngestStudy (same parser, grouping and move mapping as the import), with a
// repository that captures the result instead of saving it.
async function parseStudy(pgn: string, engine: IEngineService): Promise<IngestStudyData> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = {
    countProgress: async () => 0,
    upsertStudy: async (data) => {
      captured.push(data)
      return { id: 'in-place', name: data.openingName }
    },
  }
  const noCoach = { generateExplanationsBatch: async () => ({}) }
  await new IngestStudy(new PgnParserService(), engine, noCoach, repo).execute(pgn, { useAuthorComments: true })
  return captured[0]
}

interface ProgressSnapshot {
  count: number
  // The date each student's review of each exercise comes back, by "user:exercise".
  reviews: Map<string, number>
  submissions: number
}

async function progressSnapshot(prisma: PrismaService, openingId: string): Promise<ProgressSnapshot> {
  const where = { exercise: { lesson: { openingId } } }
  const rows = await prisma.userProgress.findMany({ where, select: { userId: true, exerciseId: true, nextReview: true } })
  const submissions = await prisma.practiceSubmission.count({ where })
  return { count: rows.length, reviews: new Map(rows.map((r) => [`${r.userId}:${r.exerciseId}`, r.nextReview.getTime()])), submissions }
}

// Every row that existed is still there with its date; the card that takes over from a retired one
// may have got its review, never a later one.
function keptProgress(before: ProgressSnapshot, after: ProgressSnapshot, retired: RetiredExercise[]): boolean {
  const heirs = new Set(retired.flatMap((r) => r.heir?.exerciseId ?? []))
  const kept = [...before.reviews].every(([key, date]) => {
    const now = after.reviews.get(key)
    return now === date || (now !== undefined && now < date && heirs.has(key.split(':')[1]))
  })
  const added = [...after.reviews.keys()].filter((key) => !before.reviews.has(key))
  return kept && before.submissions === after.submissions && added.every((key) => heirs.has(key.split(':')[1]))
}

function printTreePlan(plan: InPlacePlan): void {
  console.log(
    `Lições: ${plan.newLessons.length} nova(s), ${plan.lessons.length} com título, ordem ou ramo diferente, ${plan.retiredLessons.length} que sai(em).\n` +
      `Exercícios: ${plan.newExercises.length} novo(s), ${plan.exercises.length} a atualizar, ${plan.placements.length} que muda(m) de lugar ou volta(m), ` +
      `${plan.retiredExercises.length} que sai(em), ${plan.unchanged} sem mudança.`,
  )
  if (plan.lineChanges.length > 0) {
    const [lessons, titles] = [plan.lineChanges.length, plan.lineChanges.map(({ title }) => `    ${title}`).join('\n')]
    console.log(`\n${lessons === 1 ? '1 lição mudou' : `${lessons} lições mudaram`} de linha: quem já fez vê a linha nova antes de ser cobrado.\n${titles}`)
  }
  for (const lesson of plan.newLessons) console.log(`\n+ lição nova: ${lesson.order}. ${lesson.title} (${lesson.exercises.length} exercícios)`)
  for (const { label } of plan.newExercises) console.log(`\n+ ${label}`)
  for (const { title } of plan.retiredLessons) console.log(`\n- sai a lição ${title}: some das telas, o progresso fica guardado`)
  for (const { label, exerciseId, heir } of plan.retiredExercises) {
    console.log(`\n- sai ${label}  [${exerciseId}]${heir ? `\n    a revisão segue no cartão igual: ${heir.label}` : ''}`)
  }
  for (const { before, after, returns } of plan.lessons) {
    console.log(`\n• ${before.title}${returns ? ': volta ao curso' : ''}`)
    if (before.title !== after.title) console.log(`    título: "${before.title}" → "${after.title}"`)
    if (before.order !== after.order) console.log(`    ordem: ${before.order} → ${after.order}`)
    if (before.branch !== after.branch) console.log(`    ramo: ${before.branch ?? '(nenhum)'} → ${after.branch ?? '(nenhum)'}`)
    if (before.quickStart !== after.quickStart) console.log(`    começo rápido: ${after.quickStart ? 'entra' : 'sai'}`)
    if (before.part !== after.part) console.log(`    parte: ${before.part} → ${after.part}`)
    if (before.promise !== after.promise) console.log(`    promessa: ${before.promise ?? '(nenhuma)'} → ${after.promise ?? '(nenhuma)'}`)
    const [had, has] = [before.next, after.next].map((next) => (next ? Object.values(writeLessonNext(next)).join(' / ') : '(nada)'))
    if (had !== has) console.log(`    e agora: ${had} → ${has}`)
  }
  for (const { label, returns } of plan.placements) console.log(`\n• ${label}: ${returns ? 'volta ao curso' : 'mudou de lição ou de tipo'}`)
  for (const change of plan.exercises) {
    const { before, after } = change
    console.log(`\n• ${change.label}  [${change.exerciseId}]`)
    if (before.title !== after.title) console.log(`    título: "${before.title}" → "${after.title}"`)
    if (before.initialFen !== after.initialFen) console.log(`    FEN: ${before.initialFen} → ${after.initialFen}`)
    if (before.description !== after.description) console.log(`    descrição: "${before.description ?? ''}" → "${after.description ?? ''}"`)
    const { challenges } = change
    if (challenges.changed.length > 0) console.log(`    desafios: ${challenges.before} → ${challenges.after} (mudam: ${challenges.changed.join(', ')})`)
    console.log(`    lances: ${before.moveCount} → ${after.moveCount}`)
    const lineBefore = before.mainLine.join(' ')
    const lineAfter = after.mainLine.join(' ')
    console.log(lineBefore === lineAfter ? `    linha: ${lineAfter}` : `    linha: ${lineBefore} → ${lineAfter}`)
    console.log(`    lances com alternativas: ${change.alternatives.before} → ${change.alternatives.after}`)
    for (const c of change.comments) {
      console.log(`    comentário em ${c.at}:\n      - ${c.before ?? '(nenhum)'}\n      + ${c.after ?? '(nenhum)'}`)
    }
    for (const s of change.sources) console.log(`    vídeo em ${s.at}: ${s.before ?? '(nenhum)'} → ${s.after ?? '(nenhum)'}`)
  }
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
    if (change.before.source !== change.after.source) console.log(`    vídeo: ${change.before.source ?? '(nenhum)'} → ${change.after.source ?? '(nenhum)'}`)
    if (change.before.visualMarkers !== change.after.visualMarkers) {
      console.log(`    setas/círculos: ${change.before.visualMarkers} → ${change.after.visualMarkers}`)
    }
    if (change.before.alternatives !== change.after.alternatives) {
      console.log(`    outros lances: ${change.before.alternatives} → ${change.after.alternatives}`)
    }
    if (change.before.share !== change.after.share) console.log(`    frequência: ${change.before.share ?? '(sem medida)'} → ${change.after.share ?? '(sem medida)'}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
