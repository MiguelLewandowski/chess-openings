import { Readable } from 'node:stream'
import * as zlib from 'node:zlib'
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { PuzzleSampler, SkippableFrameFilter, parsePuzzleRow, zstdCompress, zstdDecoder } from '../scripts/puzzle-csv'
import { buildPuzzleTree } from '../src/modules/puzzle/puzzle-tree'

const HEADER = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate'
const ROW =
  '00sHx,q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17,e8d7 a2e6 d7d8 f7f8,1760,80,83,72,mate mateIn2 middlegame short,https://lichess.org/yyznGmXs/black#34,Italian_Game Italian_Game_Classical_Variation,'

// pzstd (what database.lichess.org ships) puts a skippable frame with the size of the next
// frame before every zstd frame; Node's decoder refuses the file as it comes.
function pzstdLike(...parts: string[]): Buffer {
  const out: Buffer[] = []
  for (const part of parts) {
    const frame = zstdCompress(Buffer.from(part))
    const skippable = Buffer.alloc(12)
    skippable.writeUInt32LE(0x184d2a50, 0)
    skippable.writeUInt32LE(4, 4)
    skippable.writeUInt32LE(frame.length, 8)
    out.push(skippable, frame)
  }
  return Buffer.concat(out)
}

async function readAll(input: Buffer, chunk: number): Promise<string> {
  const chunks: Buffer[] = []
  for (let i = 0; i < input.length; i += chunk) chunks.push(input.subarray(i, i + chunk))
  const stream = Readable.from(chunks).pipe(new SkippableFrameFilter()).pipe(zstdDecoder())
  let text = ''
  for await (const piece of stream) text += piece.toString()
  return text
}

// Node only reads zstd from 22.15 on; the CI runs Node 20, where the importer refuses to start
// anyway. The filter is exercised where the import actually runs.
const zlibHasZstd = typeof (zlib as { createZstdDecompress?: unknown }).createZstdDecompress === 'function'

;(zlibHasZstd ? describe : describe.skip)('SkippableFrameFilter', () => {
  it('should let Node decode a pzstd file, whatever the chunk size', async () => {
    const file = pzstdLike(`${HEADER}\n`, `${ROW}\n`, 'third frame\n')
    for (const size of [3, 7, 64, 100_000]) {
      expect(await readAll(file, size)).toBe(`${HEADER}\n${ROW}\nthird frame\n`)
    }
  })

  it('should pass a plain zstd file through untouched', async () => {
    expect(await readAll(zstdCompress(Buffer.from('plain\n')), 5)).toBe('plain\n')
  })
})

describe('parsePuzzleRow', () => {
  it('should read a row of the Lichess CSV', () => {
    expect(parsePuzzleRow(ROW)).toEqual({
      lichessId: '00sHx',
      fen: 'q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17',
      moves: 'e8d7 a2e6 d7d8 f7f8',
      rating: 1760,
      ratingDeviation: 80,
      popularity: 83,
      nbPlays: 72,
      themes: ['mate', 'mateIn2', 'middlegame', 'short'],
      openingTags: ['Italian_Game', 'Italian_Game_Classical_Variation'],
    })
  })

  it('should refuse the header and a broken row', () => {
    expect(parsePuzzleRow(HEADER)).toBeNull()
    expect(parsePuzzleRow('abc,def')).toBeNull()
  })
})

const base = parsePuzzleRow(ROW)!

describe('PuzzleSampler', () => {
  const row = (over: Partial<typeof base>) => ({ ...base, ...over })
  const options = { minRating: 400, maxRating: 1600, minPopularity: 80, minPlays: 50, maxDeviation: 90, perBucket: 2, limit: 100 }

  it('should keep only beginner-range, popular, well-played and settled puzzles', () => {
    const sampler = new PuzzleSampler(options)
    expect(sampler.accept(row({ rating: 900 }))).toBe(true)
    expect(sampler.accept(row({ rating: 1700 }))).toBe(false)
    expect(sampler.accept(row({ rating: 900, popularity: 50 }))).toBe(false)
    expect(sampler.accept(row({ rating: 900, nbPlays: 10 }))).toBe(false)
    expect(sampler.accept(row({ rating: 900, ratingDeviation: 120 }))).toBe(false)
  })

  it('should cap each rating band and theme, so no pattern floods the cut', () => {
    const sampler = new PuzzleSampler(options)
    const fork = row({ rating: 900, themes: ['fork', 'short'] })
    expect([sampler.accept(fork), sampler.accept(fork), sampler.accept(fork)]).toEqual([true, true, false])
    expect(sampler.accept(row({ rating: 900, themes: ['pin'] }))).toBe(true)
    expect(sampler.accept(row({ rating: 1050, themes: ['fork'] }))).toBe(true)
  })

  it('should stop at the total limit', () => {
    const sampler = new PuzzleSampler({ ...options, perBucket: 10, limit: 2 })
    sampler.accept(row({ rating: 900 }))
    sampler.accept(row({ rating: 900 }))
    expect(sampler.accept(row({ rating: 900 }))).toBe(false)
    expect(sampler.full).toBe(true)
  })
})

describe('buildPuzzleTree', () => {
  it('should play the opponent first and the student after, from the FEN before the blunder', () => {
    const tree = buildPuzzleTree(base.fen, base.moves.split(' '))!
    expect(tree.playerColor).toBe('white')
    expect(tree.moves.map((m) => [m.san, m.isOpponentResponse])).toEqual([
      ['Kd7', true],
      ['Be6+', false],
      ['Kd8', true],
      ['Qf8#', false],
    ])
  })

  it('should accept any mate on a mate in one, as Lichess does', () => {
    // Back rank: both Rd8# and Re8# mate after Black's ...b6.
    const tree = buildPuzzleTree('6k1/1p3ppp/8/8/8/8/5PPP/3RR1K1 b - - 0 1', ['b7b6', 'd1d8'])!
    const last = tree.moves.filter((m) => !m.isOpponentResponse).map((m) => m.san).sort()
    expect(last).toEqual(['Rd8#', 'Re8#'])
  })
})

// The real file, when present (not in CI): the first rows decode and parse.
const REAL_FILE = process.env.LICHESS_PUZZLE_FILE
;(REAL_FILE ? it : it.skip)('should read the real Lichess file', async () => {
  const lines = createInterface({ input: createReadStream(REAL_FILE!).pipe(new SkippableFrameFilter()).pipe(zstdDecoder()) })
  let read = 0
  for await (const line of lines) {
    if (read === 0) expect(line).toBe(HEADER)
    else expect(parsePuzzleRow(line)).not.toBeNull()
    if (++read > 50) break
  }
  lines.close()
}, 60_000)
