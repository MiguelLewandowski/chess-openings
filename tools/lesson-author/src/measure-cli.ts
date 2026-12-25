import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { auditedText, popularMistakes } from '@chess-openings/domain'
import { moveLabel } from './chess/notation'
import { readCourse, type StudentMove } from './course'
import { measureCourse, type Reason } from './course-measure'
import { cache, createEngine, createExplorer, resolveUserPath } from './setup'
import { ratingBuckets } from './sources/explorer'
import { LichessTablebase } from './sources/tablebase'

const HELP = `
Mede os lances de um curso pronto, para que nenhum lance bom do aluno seja chamado de erro.

Uso:
  pnpm lessons:measure <curso.pgn>... [opções]

O arquivo é o de pnpm lessons:export, ou o que o professor mandou no formato do importador. Vários
arquivos na mesma chamada são um curso só, na ordem.

Opções:
  --saida <medidas.json>   onde gravar (padrão: <curso>.medidas.json, ao lado do PGN)
  --motivos <arquivo>      motivos escritos à mão: [{ "fen", "san", "why" }]; valem no lugar dos automáticos
  --sem-partidas           posições montadas para a aula: não procura partidas nem grava frequência
  --rating <de-até>        nível dos alunos (padrão: 1200-1400)
  --depth <n>              profundidade do Stockfish (padrão: 16)
  --stockfish <caminho>    executável do Stockfish (ou STOCKFISH_PATH)

Até 7 peças, quem julga é a base de finais: mesmo resultado e quase tão rápido também serve; ganhar
bem mais devagar é um deslize, e o motivo diz que ainda ganha; mudar o resultado é erro, com a
resposta que prova. Acima disso valem o motor e as partidas da Lichess.

O resultado é o que pnpm lessons:alternatives grava no banco, sem mexer em lição nem em progresso.
`

const BORDER_DEPTH = 20

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      saida: { type: 'string' },
      motivos: { type: 'string' },
      'sem-partidas': { type: 'boolean', default: false },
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
  const pgn = auditedText(await Promise.all(files.map((f) => readFile(f, 'utf8'))))
  const course = readCourse(pgn)
  const reasons = values.motivos ? (JSON.parse(await readFile(resolveUserPath(values.motivos), 'utf8')) as Reason[]) : []
  const explorer = values['sem-partidas'] ? null : createExplorer(console.error, ratingBuckets(values.rating))
  const engine = createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log: console.error })
  const deepEngine = createEngine({ stockfish: values.stockfish, depth: BORDER_DEPTH, log: () => {} })
  const language = pgn.match(/^\[Language "(\w+)"\]/m)?.[1] ?? 'pt'

  let measure
  try {
    measure = await measureCourse(course, {
      tablebase: new LichessTablebase(cache),
      engine,
      deepEngine,
      explorer: explorer?.available ? explorer : null,
      portuguese: language === 'pt',
      reasons,
      onProgress: (done, total) => {
        if (done % 25 === 0 || done === total) console.error(`  posições medidas: ${done} de ${total}`)
      },
    })
  } finally {
    await Promise.all([engine.close(), deepEngine.close()])
  }

  const out = values.saida ? resolveUserPath(values.saida) : `${files[0].replace(/\.pgn$/i, '')}.medidas.json`
  await writeFile(out, `${JSON.stringify(measure.positions, null, 1)}\n`)

  const { measured, withOther, mistakes, withReason, unanswered, weaker, conflicts, unusedReasons } = measure
  console.log(`${course.name}`)
  console.log(`  posições do aluno medidas: ${measured}; com outro lance bom: ${withOther}`)
  console.log(`  erros com o castigo: ${mistakes}; com motivo escrito: ${withReason}${language === 'pt' ? '' : ' (o motivo automático só existe em português)'}`)
  console.log(`  sem resposta: ${unanswered.length}`)
  for (const line of unanswered) console.log(`    ${line}`)
  if (weaker.length > 0) console.log(`  o curso joga um lance que rende menos (confira se é de propósito): ${weaker.length}`)
  for (const line of weaker) console.log(`    ${line}`)
  console.log(`  brigas entre lições: ${conflicts.length}`)
  for (const { asked, taught, fen } of conflicts) console.log(`    ${labelOf(asked)} x ${labelOf(taught)}: ${verdictOn(asked, taught.node.san)} | ${fen}`)
  for (const { san, fen } of unusedReasons) console.log(`  MOTIVO SEM LUGAR: ${san} em ${fen} não está entre os erros`)
  console.log(`\nMedidas: ${out}\nPara gravar: pnpm lessons:alternatives ${out} --slug <curso>`)
  return unanswered.length > 0 || unusedReasons.length > 0 ? 1 : 0
}

const labelOf = ({ where, node }: StudentMove): string => `${where}: ${moveLabel(node.moveNumber, node.color, node.san)}`

function verdictOn({ node }: StudentMove, san: string): string {
  if (!node.alternatives) return 'sem medida'
  const mistake = popularMistakes(node.alternatives).find((m) => m.san === san)
  return mistake ? (mistake.why ?? `perde ${mistake.loss}`) : 'pior, fora da lista'
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? `Erro: ${error.message}` : error)
    process.exit(1)
  })
