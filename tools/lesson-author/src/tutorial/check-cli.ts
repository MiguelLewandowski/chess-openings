// Checks the tutorials before they are imported: the board proofs always, and the engine
// judgement of every practice step when Stockfish is available (STOCKFISH_PATH or --stockfish).
//   pnpm --filter @chess-openings/lesson-author tutorial:check [--depth 20] [--licao <parte do título>]
import '../setup'
import { existsSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { StockfishEngine } from '../sources/engine'
import { boardProblems, engineProblems, type Problem } from './check'
import { TUTORIALS } from './catalog'

const { values } = parseArgs({ options: { stockfish: { type: 'string' }, depth: { type: 'string', default: '20' }, licao: { type: 'string' } } })

async function main(): Promise<number> {
  const problems: Problem[] = []
  for (const tutorial of TUTORIALS) problems.push(...boardProblems(tutorial.content))
  console.log(`Tabuleiro: ${problems.length === 0 ? 'ok' : `${problems.length} problema(s)`}`)

  const path = values.stockfish ?? process.env.STOCKFISH_PATH
  if (!path || !existsSync(path)) {
    console.log('Engine: Stockfish não encontrado (STOCKFISH_PATH); a checagem de engine ficou de fora.')
  } else {
    const engine = new StockfishEngine(path, Number(values.depth))
    try {
      for (const tutorial of TUTORIALS.filter((t) => t.engineChecked)) {
        const lessons = tutorial.content.lessons.filter((l) => !values.licao || l.title.toLowerCase().includes(values.licao.toLowerCase()))
        problems.push(...(await engineProblems({ ...tutorial.content, lessons }, engine, (line) => console.log(line))))
      }
    } finally {
      await engine.close()
    }
  }
  for (const { where, message } of problems) console.error(`- ${where}: ${message}`)
  return problems.length === 0 ? 0 : 1
}

main().then((code) => process.exit(code))
