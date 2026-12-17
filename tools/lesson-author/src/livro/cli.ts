// Checks a book of lessons that start from a position (endgames, middlegame structures) and,
// when nothing is wrong, writes its PGN for the importer:
//   pnpm lessons:livro tools/lesson-author/livros/finais-essenciais.json [--saida content/livros/x.pgn] [--licao Lucena]
//   pnpm lessons:livro --posicao "8/8/3k4/8/8/2K5/4P3/8 w - - 0 1"     (dossier of one position)
// Up to 7 pieces the judge is the tablebase (Syzygy, through Lichess); above that, Stockfish.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { cache, repoRoot, userCwd } from '../setup'
import { StockfishEngine } from '../sources/engine'
import { LichessTablebase, type Outcome } from '../sources/tablebase'
import { boardProblems, engineProblems, type Problem } from '../tutorial/check'
import { tutorialToPgn } from '../tutorial/pgn'
import { lessonsForEngine, tablebaseProblems } from './check'
import { parseBook } from './schema'

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    saida: { type: 'string' },
    licao: { type: 'string' },
    posicao: { type: 'string' },
    stockfish: { type: 'string' },
    depth: { type: 'string', default: '20' },
  },
})

const NAME: Record<Outcome, string> = { win: 'vitória', draw: 'empate', loss: 'derrota' }

async function dossier(fen: string): Promise<number> {
  const result = await new LichessTablebase(cache).probe(fen)
  if (!result?.outcome) {
    console.error(`Sem resposta da tablebase para ${fen} (mais de 7 peças ou posição inválida).`)
    return 1
  }
  console.log(`${fen}\nResultado para quem joga: ${NAME[result.outcome]}${result.distance ? ` (${result.distance} meios-lances)` : ''}`)
  const order = (o: Outcome | null) => (o === 'win' ? 0 : o === 'draw' ? 1 : 2)
  const moves = [...result.moves].sort((a, b) => order(a.outcome) - order(b.outcome) || (a.distance ?? 0) - (b.distance ?? 0))
  for (const move of moves) console.log(`  ${move.san.padEnd(8)} ${move.outcome ? NAME[move.outcome] : '?'}${move.distance !== null ? `  ${move.distance}` : ''}`)
  return 0
}

async function main(): Promise<number> {
  if (values.posicao) return dossier(values.posicao)
  const [file] = positionals
  if (!file) {
    console.error('Uso: pnpm lessons:livro <livro.json> [--saida arquivo.pgn] [--licao trecho] | --posicao "<FEN>"')
    return 1
  }
  const source = path.resolve(userCwd, file)
  const book = parseBook(JSON.parse(readFileSync(source, 'utf8')))
  const lessons = book.lessons.filter((l) => !values.licao || l.title.toLowerCase().includes(values.licao.toLowerCase()))
  const selected = { ...book, lessons }

  const problems: Problem[] = [...boardProblems(selected)]
  console.log(`Tabuleiro: ${problems.length === 0 ? 'ok' : `${problems.length} problema(s)`}`)
  problems.push(...(await tablebaseProblems(selected, new LichessTablebase(cache), (line) => console.log(line))))

  const forEngine = lessonsForEngine(selected)
  if (forEngine.length > 0) {
    const stockfish = values.stockfish ?? process.env.STOCKFISH_PATH
    if (!stockfish || !existsSync(stockfish)) {
      problems.push({ where: forEngine.map((l) => l.title).join(', '), message: 'mais de 7 peças e sem Stockfish (STOCKFISH_PATH): ninguém conferiu' })
    } else {
      const engine = new StockfishEngine(stockfish, Number(values.depth))
      try {
        problems.push(...(await engineProblems({ ...selected, lessons: forEngine }, engine, (line) => console.log(line))))
      } finally {
        await engine.close()
      }
    }
  }

  for (const { where, message } of problems) console.error(`- ${where}: ${message}`)
  if (problems.length > 0) {
    console.error(`\n${problems.length} problema(s): o PGN não foi escrito.`)
    return 1
  }
  // A partial book (--licao) is for checking only: importing it would replace the whole course.
  if (values.licao) {
    console.log('\nTudo certo nas lições escolhidas (com --licao o PGN não é escrito).')
    return 0
  }
  const target = values.saida ? path.resolve(userCwd, values.saida) : path.join(repoRoot, 'content', 'livros', `${path.basename(source, '.json')}.pgn`)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, tutorialToPgn(book))
  console.log(`\n${book.lessons.length} lição(ões) conferidas → ${target}`)
  return 0
}

main().then((code) => process.exit(code))
