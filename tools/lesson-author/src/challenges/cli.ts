import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { cache, createEngine, resolveUserPath } from '../setup'
import { LichessTablebase } from '../sources/tablebase'
import { checkChallenge, gatherEvidence } from './check'
import { readChallenges } from './read'

const HELP = `
Confere os desafios de um curso antes de virarem lição.

Uso:
  pnpm lessons:challenges <desafios.json>... [opções]

O arquivo é uma lista de desafios: { id, licao, ordem, fen, tipo, pede, aceita, acerto, erros }.
Também lê os nomes que o app usa (kind, ask, rule, accept, after, misses). Formato no README.

O que confere:
  - todo lance aceito faz o que o pedido diz e não perde material (motor e base de finais);
  - nenhum lance que faz o que o pedido diz ficou de fora;
  - o que as frases dizem está no tabuleiro: peça e casa, fileira e coluna, fuga do rei, quem
    captura, quem entra na frente, defesa, xeque, mate e afogamento.

Opções:
  --frases                 lista as frases que o programa não sabe conferir
  --so-tabuleiro           sem motor e sem internet (não diz se o lance perde material)
  --depth <n>              profundidade do Stockfish (padrão: 12)
  --stockfish <caminho>    executável do Stockfish (ou STOCKFISH_PATH)
`

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      frases: { type: 'boolean', default: false },
      'so-tabuleiro': { type: 'boolean', default: false },
      depth: { type: 'string', default: '12' },
      stockfish: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length === 0) {
    console.log(HELP)
    return values.help ? 0 : 1
  }
  const started = Date.now()
  const files = await Promise.all(positionals.map((file) => readFile(resolveUserPath(file), 'utf8')))
  const entries = files.flatMap((text) => readChallenges(JSON.parse(text)))
  const engine = values['so-tabuleiro'] ? null : createEngine({ stockfish: values.stockfish, depth: Number(values.depth), log: console.error })
  const evidence = await gatherEvidence(entries, engine, engine && new LichessTablebase(cache)).finally(() => engine?.close())
  const reports = entries.map((entry) => checkChallenge(entry, evidence.get(entry)))

  for (const { where, findings } of reports.filter((r) => r.findings.length > 0)) {
    console.log(where)
    for (const { level, text } of findings) console.log(`  ${level === 'error' ? 'ERRO' : 'confira'}: ${text}`)
  }
  const count = (level: string) => reports.flatMap((r) => r.findings).filter((f) => f.level === level).length
  const sentences = reports.reduce((sum, r) => sum + r.sentences, 0)
  const unread = reports.flatMap((r) => r.unread.map((text) => `${r.where}: ${text}`))
  if (values.frases) for (const text of unread) console.log(`  sem conferir: ${text}`)
  console.log(`\n${entries.length} desafios em ${Math.round((Date.now() - started) / 1000)} s: ${count('error')} erros, ${count('look')} para conferir.`)
  console.log(`Frases: ${sentences}; ${unread.length} não dizem nada que o programa saiba conferir${values.frases || unread.length === 0 ? '' : ' (--frases mostra)'}.`)
  return count('error') > 0 ? 1 : 0
}

main()
  .then((code) => process.exit(code))
  .catch((problem: unknown) => {
    console.error(problem instanceof Error ? `Erro: ${problem.message}` : problem)
    process.exit(1)
  })
