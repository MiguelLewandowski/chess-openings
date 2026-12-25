import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { cache, createEngine, resolveUserPath } from '../setup'
import { LichessTablebase } from '../sources/tablebase'
import { checkChallenge, gatherEvidence } from './check'
import type { Finding } from './claims'
import { checkCourse, isLessonFile, readLesson, type CourseLesson } from './course'
import { checkLessons, type LessonToCheck } from './lessons'
import { checkForPgn, courseToPgn } from './pgn'
import { readChallenges, type ChallengeEntry } from './read'

const HELP = `
Confere os desafios de um curso e escreve o PGN que o importador lê.

Uso:
  pnpm lessons:challenges <pasta> --pgn <saida.pgn>
  pnpm lessons:challenges <arquivo.json>... [opções]

A pasta é um curso, com um arquivo por lição: { curso, ordem, chave, titulo, promessa, fica,
desafios }. Um arquivo também pode ser só a lista de desafios: { id, licao, ordem, fen, tipo, pede,
aceita, acerto, erros }. Também lê os nomes que o app usa (kind, ask, rule, accept, after, misses).
Formato no README.

O que confere:
  - todo lance aceito faz o que o pedido diz e não perde material (motor e base de finais);
  - nenhum lance que faz o que o pedido diz ficou de fora;
  - o que as frases dizem está no tabuleiro: peça e casa, fileira e coluna, fuga do rei, quem
    captura, quem entra na frente, defesa, xeque, mate e afogamento.

Opções:
  --pgn <saida.pgn>        escreve o curso, se não houver nenhum erro
  --frases                 lista as frases que o programa não sabe conferir
  --so-tabuleiro           sem motor e sem internet (não diz se o lance perde material)
  --depth <n>              profundidade do Stockfish (padrão: 16)
  --stockfish <caminho>    executável do Stockfish (ou STOCKFISH_PATH)
`

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pgn: { type: 'string' },
      frases: { type: 'boolean', default: false },
      'so-tabuleiro': { type: 'boolean', default: false },
      depth: { type: 'string', default: '16' },
      stockfish: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length === 0) {
    console.log(HELP)
    return values.help ? 0 : 1
  }
  const started = Date.now()
  const { lessons, loose, whole } = await readFiles(positionals)
  if (values.pgn && (lessons.length === 0 || loose.length > 0)) throw new Error('para escrever o PGN, todo arquivo precisa ser uma lição (com curso, ordem, chave e titulo)')
  const entries = [...lessons.flatMap((lesson) => lesson.challenges), ...loose]
  const engine = values['so-tabuleiro'] ? null : createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log: console.error })
  const evidence = await gatherEvidence(entries, engine, engine && new LichessTablebase(cache)).finally(() => engine?.close())
  const reports = entries.map((entry) => {
    const report = checkChallenge(entry, evidence.get(entry))
    return loose.includes(entry) ? report : { ...report, findings: [...report.findings, ...checkForPgn(entry)] }
  })
  const course = [...checkCourse(lessons, whole), ...checkLessons([...lessons.map(courseLesson), ...looseLessons(loose)])]

  for (const { where, findings } of reports.filter((r) => r.findings.length > 0)) {
    console.log(where)
    print(findings)
  }
  if (course.length > 0) console.log('As lições')
  print(course)
  const count = (level: Finding['level']) => [...course, ...reports.flatMap((r) => r.findings)].filter((f) => f.level === level).length
  const sentences = reports.reduce((sum, r) => sum + r.sentences, 0)
  const unread = reports.flatMap((r) => r.unread.map((text) => `${r.where}: ${text}`))
  if (values.frases) for (const text of unread) console.log(`  sem conferir: ${text}`)
  console.log(`\n${entries.length} desafios em ${Math.round((Date.now() - started) / 1000)} s: ${count('error')} erros, ${count('look')} para conferir.`)
  console.log(`Frases: ${sentences}; ${unread.length} não dizem nada que o programa saiba conferir${values.frases || unread.length === 0 ? '' : ' (--frases mostra)'}.`)
  if (count('error') > 0) {
    if (values.pgn) console.log('Com erro, o PGN não foi escrito.')
    return 1
  }
  if (values.pgn) {
    await writeFile(resolveUserPath(values.pgn), courseToPgn(lessons), 'utf8')
    console.log(`PGN de "${lessons[0].curso}", com ${lessons.length} lições: ${resolveUserPath(values.pgn)}`)
  }
  return 0
}

const courseLesson = ({ titulo, promessa, fica, ensinaCasas, challenges }: CourseLesson): LessonToCheck => ({
  name: `lição "${titulo}"`,
  challenges,
  texts: [promessa, fica].filter((text) => text != null),
  teachesSquares: ensinaCasas ?? false,
})

// A loose list says the lesson in each challenge.
function looseLessons(entries: ChallengeEntry[]): LessonToCheck[] {
  const names = [...new Set(entries.map((entry) => entry.licao))]
  return names.map((name) => ({ name: name ? `lição ${name}` : 'lista', challenges: entries.filter((entry) => entry.licao === name) }))
}

function print(findings: Finding[]): void {
  for (const { level, text } of findings) console.log(`  ${level === 'error' ? 'ERRO' : 'confira'}: ${text}`)
}

// A folder is a whole course; files by themselves may be some of its lessons.
async function readFiles(paths: string[]): Promise<{ lessons: CourseLesson[]; loose: ChallengeEntry[]; whole: boolean }> {
  const lessons: CourseLesson[] = []
  const loose: ChallengeEntry[] = []
  let whole = false
  for (const given of paths.map(resolveUserPath)) {
    const isFolder = (await stat(given)).isDirectory()
    whole ||= isFolder
    const files = isFolder ? (await readdir(given)).filter((name) => name.endsWith('.json')).sort().map((name) => path.join(given, name)) : [given]
    if (files.length === 0) throw new Error(`nenhum .json em ${given}`)
    for (const file of files) {
      const raw = parseJson(await readFile(file, 'utf8'), path.basename(file))
      if (isFolder || isLessonFile(raw)) lessons.push(readLesson(raw, path.basename(file)))
      else loose.push(...readChallenges(raw))
    }
  }
  return { lessons: lessons.sort((a, b) => a.ordem - b.ordem), loose, whole }
}

function parseJson(text: string, file: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch (problem) {
    throw new Error(`${file}: ${problem instanceof Error ? problem.message : String(problem)}`)
  }
}

main()
  .then((code) => process.exit(code))
  .catch((problem: unknown) => {
    console.error(problem instanceof Error ? `Erro: ${problem.message}` : problem)
    process.exit(1)
  })
