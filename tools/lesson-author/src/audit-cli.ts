import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { auditedText, courseAuditPath, type CourseAudit } from '@chess-openings/domain'
import { auditCourse, auditHeader } from './audit'
import { LANGUAGES, type Language } from './chess/notation'
import { readCourse } from './course'
import { readWaivers } from './coverage'
import { cache, createEngine, createExplorer, resolveUserPath, waiversPath } from './setup'
import { ratingBuckets } from './sources/explorer'
import { LichessTablebase } from './sources/tablebase'

const HELP = `
Confere o xadrez de um curso pronto: motor local, partidas da Lichess e tabela de finais.

Uso:
  pnpm lessons:audit <arquivo.pgn>... [opções]

Vários arquivos na mesma chamada são um curso só, na ordem, como em lessons:import.

Opções:
  --rating <de-até>      nível dos alunos (padrão: 1200-1400)
  --depth <n>            profundidade do Stockfish (padrão: 16)
  --stockfish <caminho>  executável do Stockfish (ou STOCKFISH_PATH)

Bloqueia: lance do aluno que perde mais de 0,50; a mesma posição com dois lances; cartão repetido,
raro ou fácil demais; outro lance bom que o cartão contaria como erro; texto que promete o que o
motor não confirma; linha citada ilegal; resposta comum do adversário sem lance do curso.
Uma perda suspeita é medida de novo em profundidade 22 antes de bloquear.

Grava <arquivo>.conferencia.json ao lado do PGN. O importador só aceita o curso com esse
arquivo em dia e sem bloqueio. Um lance ruim mostrado de propósito leva ? no PGN ("4. g4?").

Precisa de Stockfish e de LICHESS_TOKEN.
`

const DEEP = 22

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      rating: { type: 'string', default: '1200-1400' },
      depth: { type: 'string', default: '16' },
      stockfish: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length === 0) {
    console.log(HELP)
    return values.help ? 0 : 1
  }
  const files = positionals.map(resolveUserPath)
  const [file] = files
  const pgn = auditedText(await Promise.all(files.map((f) => readFile(f, 'utf8'))))
  const course = readCourse(pgn)
  const explorer = createExplorer(console.error, ratingBuckets(values.rating))
  if (!explorer.available) throw new Error('Defina LICHESS_TOKEN: a conferência usa as partidas da Lichess.')
  const waived = readWaivers(await readFile(waiversPath(file), 'utf8').catch(() => ''))

  const engine = createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log: console.error })
  const deepEngine = createEngine({ stockfish: values.stockfish, depth: DEEP, log: () => {} })
  let audit: CourseAudit
  try {
    const findings = await auditCourse(course, {
      engine,
      deepEngine,
      explorer,
      tablebase: new LichessTablebase(cache),
      language: languageOf(pgn),
      waived,
      onProgress: (done, total) => {
        if (done % 50 === 0 || done === total) console.error(`  lances conferidos: ${done} de ${total}`)
      },
    })
    const sha256 = createHash('sha256').update(pgn).digest('hex')
    audit = { ...auditHeader(sha256, engine.name, explorer.ratings), ...findings }
  } finally {
    await Promise.all([engine.close(), deepEngine.close()])
  }

  const out = courseAuditPath(file)
  await writeFile(out, `${JSON.stringify(audit, null, 2)}\n`)
  console.log(`${course.name}: ${audit.moves} lances do aluno conferidos, o pior perde ${audit.worstLoss.toFixed(2)}`)
  for (const message of audit.warnings) console.log(`  aviso: ${message}`)
  for (const message of audit.blocks) console.log(`  BLOQUEIA: ${message}`)
  console.log(`\n${audit.blocks.length} bloqueio(s), ${audit.warnings.length} aviso(s). Resultado: ${out}`)
  return audit.blocks.length > 0 ? 1 : 0
}

function languageOf(pgn: string): Language {
  const tag = pgn.match(/^\[Language "(\w+)"\]/m)?.[1]
  return LANGUAGES.find((l) => l === tag) ?? 'pt'
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? `Erro: ${error.message}` : error)
    process.exit(1)
  })
