// Imports a beginner cut of the Lichess puzzle database (database.lichess.org, CC0) into the
// database DATABASE_URL points at. Reads the official .csv.zst as it streams (the file is ~300 MB
// compressed, 6 million puzzles), keeps the popular, much-played puzzles from 400 to 1600 and caps
// each rating band and theme so no pattern floods the cut.
//
//   pnpm puzzles:import ~/Downloads/lichess_db_puzzle.csv.zst --check
//   pnpm puzzles:import ~/Downloads/lichess_db_puzzle.csv.zst
//   pnpm puzzles:import ~/Downloads/lichess_db_puzzle.csv.zst --limite 50000 --por-faixa 400
//
// Idempotent: a puzzle already stored (same Lichess id) is skipped, so a second run, or one that
// died halfway, only adds what is missing.
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import { PrismaClient } from '@prisma/client'
import { puzzleBand } from '@chess-openings/domain'
import { PuzzleSampler, SkippableFrameFilter, parsePuzzleRow, zstdDecoder, type LichessPuzzleRow, type SamplerOptions } from './puzzle-csv'
import { buildPuzzleTree } from '../src/modules/puzzle/puzzle-tree'

const USAGE = `Uso: pnpm puzzles:import <lichess_db_puzzle.csv.zst> [opções] [--check]

  --min <n>          rating mínimo (padrão 400)
  --max <n>          rating máximo (padrão 1600)
  --popularidade <n> popularidade mínima, de -100 a 100 (padrão 85)
  --jogadas <n>      vezes jogado no mínimo (padrão 300)
  --desvio <n>       desvio máximo do rating do puzzle (padrão 90)
  --por-faixa <n>    máximo por faixa de 100 pontos e tema (padrão 1500)
  --limite <n>       total máximo (padrão 200000)
  --check            só lê e conta, sem banco: mostra o recorte por faixa e tema

Baixe o arquivo em https://database.lichess.org/#puzzles (licença CC0).`

const BATCH = 2000

function numberOption(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined) return fallback
  const n = Number(value)
  if (!Number.isFinite(n)) throw new Error(`--${name} precisa ser um número (recebeu "${value}").`)
  return n
}

// Deterministic, so the same puzzle gets the same key on every import.
function seedOf(lichessId: string): number {
  let hash = 0x811c9dc5
  for (const char of lichessId) {
    hash ^= char.charCodeAt(0)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash % 2 ** 31
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      min: { type: 'string' },
      max: { type: 'string' },
      popularidade: { type: 'string' },
      jogadas: { type: 'string' },
      desvio: { type: 'string' },
      'por-faixa': { type: 'string' },
      limite: { type: 'string' },
      check: { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  })
  if (values.help || positionals.length !== 1) {
    console.log(USAGE)
    process.exit(values.help ? 0 : 1)
  }

  const options: SamplerOptions = {
    minRating: numberOption(values.min, 400, 'min'),
    maxRating: numberOption(values.max, 1600, 'max'),
    minPopularity: numberOption(values.popularidade, 85, 'popularidade'),
    minPlays: numberOption(values.jogadas, 300, 'jogadas'),
    maxDeviation: numberOption(values.desvio, 90, 'desvio'),
    perBucket: numberOption(values['por-faixa'], 1500, 'por-faixa'),
    limit: numberOption(values.limite, 200_000, 'limite'),
  }
  const sampler = new PuzzleSampler(options)
  const prisma = values.check ? null : new PrismaClient()
  const started = Date.now()

  let read = 0
  let invalid = 0
  let inserted = 0
  let batch: LichessPuzzleRow[] = []

  const flush = async () => {
    if (!prisma || batch.length === 0) return
    const { count } = await prisma.puzzle.createMany({
      data: batch.map((p) => ({
        lichessId: p.lichessId,
        fen: p.fen,
        moves: p.moves,
        rating: p.rating,
        ratingDeviation: p.ratingDeviation,
        popularity: p.popularity,
        nbPlays: p.nbPlays,
        themes: p.themes,
        openingTags: p.openingTags,
        seed: seedOf(p.lichessId),
        band: puzzleBand(p.rating),
      })),
      skipDuplicates: true,
    })
    inserted += count
    batch = []
  }

  const input = createReadStream(positionals[0]).pipe(new SkippableFrameFilter()).pipe(zstdDecoder())
  const lines = createInterface({ input, crlfDelay: Infinity })
  try {
    for await (const line of lines) {
      const row = parsePuzzleRow(line)
      if (!row) continue
      read++
      if (read % 500_000 === 0) console.log(`… ${read.toLocaleString('pt-BR')} lidos, ${sampler.total.toLocaleString('pt-BR')} no recorte`)
      if (!sampler.accept(row)) {
        if (sampler.full) break
        continue
      }
      // The board plays the line with chess.js: a line it finds illegal would freeze the puzzle.
      if (!buildPuzzleTree(row.fen, row.moves.split(' '), { alternatives: false })) {
        invalid++
        continue
      }
      batch.push(row)
      if (batch.length >= BATCH) await flush()
    }
    await flush()
  } finally {
    lines.close()
    input.destroy()
    await prisma?.$disconnect()
  }

  const seconds = Math.round((Date.now() - started) / 1000)
  console.log(`\nLidos: ${read.toLocaleString('pt-BR')} | no recorte: ${sampler.total.toLocaleString('pt-BR')} | inválidos: ${invalid} | ${seconds}s`)
  if (prisma) console.log(`Inseridos agora: ${inserted.toLocaleString('pt-BR')} (os demais já estavam no banco)`)
  else printBuckets(sampler.buckets())
}

function printBuckets(buckets: Map<string, number>): void {
  const bands = new Map<string, number>()
  const themes = new Map<string, number>()
  for (const [key, count] of buckets) {
    const [band, theme] = key.split(':')
    bands.set(band, (bands.get(band) ?? 0) + count)
    themes.set(theme, (themes.get(theme) ?? 0) + count)
  }
  console.log('\nPor faixa:', [...bands].sort((a, b) => Number(a[0]) - Number(b[0])).map(([k, v]) => `${k}: ${v}`).join(' | '))
  console.log('Por tema:', [...themes].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(' | '))
  console.log('\n--check: nada foi gravado.')
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
