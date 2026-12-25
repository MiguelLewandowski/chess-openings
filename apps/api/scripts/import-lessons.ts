// Imports reviewed PGN files (e.g. the lesson-author output) straight into the database the
// DATABASE_URL points at, through the same use case as the admin import screen. The screen only
// takes a Lichess study URL; this takes local files.
//
//   pnpm lessons:import out/lesson-author/bispo-cap1.revisado.pgn out/lesson-author/bispo-cap14.revisado.pgn
//   pnpm lessons:import content/primeiros-passos.pgn --tutorial
//   pnpm lessons:import out/lesson-author/bispo.pgn --check   (only checks the format, no database)
//   pnpm lessons:import out/lesson-author/bispo-tatico.pgn --familia "Abertura do Bispo" --estilo tatico
//
// Only a course whose chess was checked goes in: `pnpm lessons:audit <arquivo.pgn>` leaves the
// result next to the PGN. Tutorials are exempt. And every course brings its sheet (content/fichas):
// the promise, whom it is for and what the student takes from it.
//
// Re-importing an opening replaces all of its lessons, so every chapter of an opening must go in
// the same call. It would erase the students' progress on them: with any, the import refuses. A path of a family is an opening of its
// own: re-importing it replaces only that path.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import {
  ContentNotReviewedError,
  IngestStudy,
  OPENING_STYLE_LABELS,
  ProgressAtRiskError,
  StudyFileError,
  auditedText,
  courseAuditPath,
  courseAuditProblem,
  parseLanguage,
  parseOpeningStyle,
  writeLessonPart,
  type Challenge,
  type CourseSheet,
  type IContentRepository,
  type IngestMoveNode,
  type IngestOptions,
  type IngestStudyData,
} from '@chess-openings/domain'
import { CourseSheetError, SHEETS_DIR, loadCourseSheet, sheetPath, writeCourseSheet } from '../src/infrastructure/course-sheets'
import { PrismaService } from '../src/infrastructure/prisma.service'
import { PgnParserService } from '../src/infrastructure/services/pgn-parser.service'
import { EngineService } from '../src/infrastructure/services/engine.service'
import { CoachService } from '../src/infrastructure/services/coach.service'
import { PrismaContentRepository } from '../src/infrastructure/repositories/prisma-content.repository'

const USAGE = `Uso: pnpm lessons:import <arquivo.pgn>... [--tutorial] [--nome "Nome da abertura"]
                          [--familia "Nome da abertura" --estilo posicional|equilibrado|tatico]
                          [--idioma pt|en|es] [--autor] [--ficha <arquivo.json>]
                          [--apagar-progresso <n>] [--check]

  --tutorial   conteúdo de tutorial: aparece no catálogo, mas fica fora das revisões
  --nome       nome da abertura (padrão: o StudyName do PGN)
  --familia    importa um caminho de uma abertura com vários estilos; vai junto com --estilo e
               dá o nome "<família> — <Estilo>" (ignora --nome)
  --estilo     o caminho: posicional, equilibrado ou tatico
  --idioma     idioma em que o curso foi escrito (padrão: o cabeçalho [Language] do PGN, senão pt);
               o conteúdo não é traduzido, só a galeria mostra primeiro os cursos do idioma do aluno
  --autor      curso de um professor parceiro: se for novo, entra como rascunho e pago, e só abre
               pelo link secreto (o que já existe continua como está)
  --ficha      a ficha do curso: promessa, para quem é, três resultados e, se quiser, a linha da
               capa (padrão: ${SHEETS_DIR}/<slug>.json). Sem ficha o curso não entra
  --apagar-progresso
               reimportar troca as lições e apaga o progresso dos alunos nelas; com progresso
               gravado, a importação só segue se <n> for o número exato de registros
  --check      só confere o formato com o importador de verdade, sem banco e sem rede: lista
               lições, exercícios e cartões e aponta cartão solto, lição ou cartão vazio,
               cartão sem pergunta, marcas [REVISAR, ficha e conferência de xadrez que falta ou venceu

Fora os tutoriais, só entra curso conferido: rode antes \`pnpm lessons:audit <arquivo.pgn>\`.
Todos os capítulos de uma abertura vão na mesma chamada: reimportar substitui as lições.`

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      tutorial: { type: 'boolean', default: false },
      nome: { type: 'string' },
      familia: { type: 'string' },
      estilo: { type: 'string' },
      idioma: { type: 'string' },
      autor: { type: 'boolean', default: false },
      ficha: { type: 'string' },
      'apagar-progresso': { type: 'string' },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length === 0) {
    console.log(USAGE)
    process.exit(values.help ? 0 : 1)
  }

  // Every file of the call becomes one course: two tutorials in the same call would merge into
  // one and replace the lessons (and the students' progress) of the tutorial already imported.
  if (values.tutorial && positionals.length > 1) {
    console.error('--tutorial importa um arquivo por chamada: cada tutorial é um curso. Nunca reimporte primeiros-passos.pgn (zera o progresso dos alunos nele).')
    process.exit(1)
  }

  const style = values.estilo === undefined ? undefined : parseOpeningStyle(values.estilo)
  if (style === null) {
    console.error(`Estilo desconhecido: "${values.estilo}". Use posicional, equilibrado ou tatico.`)
    process.exit(1)
  }
  const language = values.idioma === undefined ? undefined : parseLanguage(values.idioma)
  if (language === null) {
    console.error(`Idioma desconhecido: "${values.idioma}". Use pt, en ou es.`)
    process.exit(1)
  }
  if (Boolean(values.familia) !== Boolean(style)) {
    console.error('--familia e --estilo vão juntos: um caminho precisa dos dois.')
    process.exit(1)
  }

  const pgn = auditedText(positionals.map((file) => readFileSync(resolve(file), 'utf8')))
  const auditProblem = values.tutorial ? null : checkAudit(positionals, pgn)
  const options: IngestOptions = {
    useAuthorComments: true,
    tutorial: values.tutorial,
    authored: values.autor,
    openingName: values.nome,
    family: values.familia,
    style,
    language,
    eraseProgress: values['apagar-progresso'] === undefined ? undefined : Number(values['apagar-progresso']),
  }
  const course = await readCourse(pgn, options)
  const sheet = course && readSheet(values.ficha ?? sheetPath(course.openingSlug))
  const sheetProblem = typeof sheet === 'string' ? sheet : null
  if (values.check) {
    const formatOk = course !== null && checkFormat(course)
    if (sheetProblem) console.error(`\nFICHA: ${sheetProblem}`)
    if (auditProblem) console.error(`\nCONFERÊNCIA: ${auditProblem}`)
    process.exit(formatOk && !sheetProblem && !auditProblem ? 0 : 1)
  }
  const problem = auditProblem ?? sheetProblem
  if (!sheet || typeof sheet === 'string' || problem) {
    console.error(`Nada foi importado: ${problem ?? 'o estudo tem trechos por revisar.'}`)
    process.exit(1)
  }

  // Say where the data is going before writing anything: the same command imports locally
  // and into production, depending only on DATABASE_URL.
  const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null
  console.log(`Banco: ${target ? `${target.hostname}:${target.port}${target.pathname}` : '(DATABASE_URL do .env)'}`)

  const prisma = new PrismaService()
  await prisma.$connect()
  try {
    const useCase = new IngestStudy(new PgnParserService(), new EngineService(), new CoachService(), new PrismaContentRepository(prisma))
    const { id, name } = await useCase.execute(pgn, options)
    await writeCourseSheet(prisma, id, sheet)

    const lessons = await prisma.lesson.findMany({
      where: { openingId: id },
      orderBy: { order: 'asc' },
      select: { title: true, _count: { select: { exercises: true } } },
    })
    console.log(`\n${name}${values.tutorial ? ' (tutorial)' : ''}: ${lessons.length} lição(ões)`)
    for (const lesson of lessons) console.log(`  ${lesson.title} — ${lesson._count.exercises} exercício(s)`)

    const { status, accessMode } = await prisma.opening.findUniqueOrThrow({ where: { id }, select: { status: true, accessMode: true } })
    console.log(`\nEstado: ${status === 'DRAFT' ? 'rascunho' : 'publicado'}, ${accessMode === 'PAID' ? 'pago' : 'livre'}.`)
    if (values.autor && (status === 'PUBLISHED' || accessMode === 'FREE')) {
      console.warn('O curso já existia, e --autor só vale para curso novo. Mude o estado em /admin/cursos.')
    }
  } catch (error) {
    if (error instanceof ProgressAtRiskError) {
      console.error(`
${error.message} Nada foi gravado.

  Para corrigir o curso sem mexer no progresso (mostra o plano; grava com --apply):
    pnpm lessons:update-in-place ${positionals[0]} --slug ${error.openingSlug}
  Para apagar mesmo assim, depois de um backup, repita o comando com:
    --apagar-progresso ${error.records}`)
      process.exit(1)
    }
    throw error
  } finally {
    await prisma.$disconnect()
  }
}

function checkAudit(files: string[], pgn: string): string | null {
  const path = courseAuditPath(resolve(files[0]))
  const sha256 = createHash('sha256').update(pgn).digest('hex')
  const problem = courseAuditProblem(existsSync(path) ? readAudit(path) : null, sha256)
  return problem && `${problem}.\n  Rode: pnpm lessons:audit ${files.join(' ')}`
}

function readAudit(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
}

const countMoves = (nodes: IngestMoveNode[]): number => nodes.reduce((n, node) => n + 1 + countMoves(node.children), 0)

// The sheet, or what is wrong with it.
function readSheet(path: string): CourseSheet | string {
  try {
    return loadCourseSheet(path)
  } catch (error) {
    if (error instanceof CourseSheetError) return error.message
    throw error
  }
}

// Runs the real IngestStudy (same parser, same grouping of cards into lessons) against a
// repository that only captures what would be saved, with no engine or coach calls. Null when the
// study still has parts to review.
async function readCourse(pgn: string, options: IngestOptions): Promise<IngestStudyData | null> {
  const captured: IngestStudyData[] = []
  const repo: IContentRepository = {
    countProgress: async () => 0,
    upsertStudy: async (data) => {
      captured.push(data)
      return { id: 'check', name: data.openingName }
    },
  }
  const noEngine = { getEvaluationsBatch: async () => ({}) }
  const noCoach = { generateExplanationsBatch: async () => ({}) }
  try {
    await new IngestStudy(new PgnParserService(), noEngine, noCoach, repo).execute(pgn, options)
  } catch (error) {
    if (error instanceof ContentNotReviewedError) {
      console.error(`FORMATO: ${error.message}\n${error.pending.slice(0, 30).map((p) => `  - ${p}`).join('\n')}`)
      return null
    }
    if (error instanceof StudyFileError) {
      console.error(`FORMATO: ${error.message}`)
      return null
    }
    throw error
  }
  return captured[0]
}

// What the rules answered, for the author to check.
function answerOf(challenge: Challenge): string {
  switch (challenge.kind) {
    case 'move':
      return challenge.accept.join(' ou ')
    case 'squares':
      return challenge.squares.join(', ')
    case 'verdict':
      return `${challenge.move ? `depois de ${challenge.move}: ` : ''}${challenge.choices.join(' ou ')}`
    case 'play':
      return `${challenge.goal} em ${challenge.limit}, adversário ${challenge.rival}${challenge.guided ? ', com a seta' : ''}`
  }
}

function checkFormat(data: IngestStudyData): boolean {
  const problems: string[] = []
  const path = data.family && data.style ? `, família ${data.family}, caminho ${OPENING_STYLE_LABELS[data.style]}` : ''
  console.log(`${data.openingName} (slug ${data.openingSlug}${path}, idioma ${data.language}): ${data.lessons.length} lição(ões)`)
  for (const lesson of data.lessons) {
    const part = lesson.part === 'LINES' ? '' : ` [${writeLessonPart(lesson.part)}]`
    const series = lesson.exercises[0].challenges
    if (series) {
      console.log(`  ${lesson.order}. ${lesson.title}${part}: ${series.length} desafio(s)`)
      for (const [i, challenge] of series.entries()) console.log(`     ${i + 1}. ${challenge.ask} [${answerOf(challenge)}]`)
      if (lesson.exercises[0].description) console.log(`     No fim: ${lesson.exercises[0].description}`)
      continue
    }
    const [theory, ...rest] = lesson.exercises
    const cards = rest.filter((e) => e.cardKind)
    const branch = lesson.branch ? ` [ramo ${lesson.branch}]` : ''
    console.log(`  ${lesson.order}. ${lesson.title}${part}${branch} — ${countMoves(theory.moves)} lances, ${cards.length} cartão(ões)`)
    // A card or practice title as a lesson means it did not find the lesson it belongs to.
    if (/ \| (cr[ií]tica|armadilha|pr[aá]tica)\b/i.test(lesson.title)) problems.push(`cartão sem lição de mesmo título: "${lesson.title}"`)
    if (countMoves(theory.moves) === 0) problems.push(`lição sem lances: "${lesson.title}"`)
    for (const card of cards) {
      if (!card.description?.trim()) problems.push(`cartão sem pergunta: "${lesson.title} | ${card.title}"`)
      if (countMoves(card.moves) === 0) problems.push(`cartão sem lances: "${lesson.title} | ${card.title}"`)
    }
  }
  if (problems.length > 0) {
    console.error(`\nFORMATO: ${problems.length} problema(s)\n${problems.map((p) => `  - ${p}`).join('\n')}`)
    return false
  }
  console.log('\nFormato OK.')
  return true
}

main().catch((error: unknown) => {
  console.error(error)
  process.exit(1)
})
