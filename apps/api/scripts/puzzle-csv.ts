import { Transform, type TransformCallback } from 'node:stream'
import * as zlib from 'node:zlib'
import { PUZZLE_THEMES } from '@chess-openings/domain'

// database.lichess.org compresses with pzstd: every zstd frame comes after a "skippable frame"
// (magic 0x184D2A5?) whose 4-byte payload is the size of the frame that follows. Node's zstd
// decoder stops at the first skippable frame, so this drops them and passes the zstd frames on.
// A file with no skippable frame in front passes through untouched.
const SKIPPABLE_MASK = 0xfffffff0
const SKIPPABLE_MAGIC = 0x184d2a50

export class SkippableFrameFilter extends Transform {
  private pending: Buffer = Buffer.alloc(0)
  private skip = 0
  private skipPayload: Buffer[] = []
  private skipPayloadSize = 0
  private pass = 0
  private nextFrameSize: number | null = null
  private passAll = false

  _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    if (this.passAll) {
      this.push(chunk)
      return done()
    }
    this.pending = this.pending.length ? Buffer.concat([this.pending, chunk]) : chunk
    this.drain()
    done()
  }

  _flush(done: TransformCallback): void {
    if (this.pending.length) this.push(this.pending)
    done()
  }

  private drain(): void {
    while (this.pending.length > 0) {
      if (this.pass > 0) {
        const take = Math.min(this.pass, this.pending.length)
        this.push(this.pending.subarray(0, take))
        this.pending = this.pending.subarray(take)
        this.pass -= take
        continue
      }
      if (this.skip > 0) {
        const take = Math.min(this.skip, this.pending.length)
        this.skipPayload.push(this.pending.subarray(0, take))
        this.pending = this.pending.subarray(take)
        this.skip -= take
        if (this.skip === 0) {
          const payload = Buffer.concat(this.skipPayload)
          this.nextFrameSize = this.skipPayloadSize === 4 ? payload.readUInt32LE(0) : null
          this.skipPayload = []
        }
        continue
      }
      // At a frame boundary: need the 4-byte magic (and 4 more for a skippable frame's size).
      if (this.pending.length < 8) return
      const magic = this.pending.readUInt32LE(0)
      if ((magic & SKIPPABLE_MASK) === SKIPPABLE_MAGIC) {
        this.skipPayloadSize = this.pending.readUInt32LE(4)
        this.skip = this.skipPayloadSize
        this.pending = this.pending.subarray(8)
        if (this.skip === 0) this.nextFrameSize = null
        continue
      }
      if (this.nextFrameSize !== null) {
        this.pass = this.nextFrameSize
        this.nextFrameSize = null
        continue
      }
      // A frame of unknown size: from here on the decoder gets everything as it is.
      this.passAll = true
      this.push(this.pending)
      this.pending = Buffer.alloc(0)
      return
    }
  }
}

// zstd is built into Node from 22.15/23.8; the repository's @types/node predates it.
interface ZstdZlib {
  createZstdDecompress?: () => Transform
  zstdCompressSync?: (input: Buffer) => Buffer
}

function zstd(): Required<ZstdZlib> {
  const z = zlib as unknown as ZstdZlib
  if (!z.createZstdDecompress || !z.zstdCompressSync) throw new Error(`O Node ${process.version} não lê zstd; use o Node 22.15 ou mais novo.`)
  return z as Required<ZstdZlib>
}

// A decoder for the Lichess .csv.zst as it comes (pzstd frames included).
export function zstdDecoder(): Transform {
  return zstd().createZstdDecompress()
}

export function zstdCompress(input: Buffer): Buffer {
  return zstd().zstdCompressSync(input)
}

export interface LichessPuzzleRow {
  lichessId: string
  fen: string
  moves: string
  rating: number
  ratingDeviation: number
  popularity: number
  nbPlays: number
  themes: string[]
  openingTags: string[]
}

// PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags,DailyDate
export function parsePuzzleRow(line: string): LichessPuzzleRow | null {
  const cols = line.split(',')
  if (cols.length < 10 || cols[0] === 'PuzzleId') return null
  const [lichessId, fen, moves, rating, deviation, popularity, plays, themes, , openingTags] = cols
  const numbers = [rating, deviation, popularity, plays].map(Number)
  if (!lichessId || !fen || !moves || numbers.some((n) => !Number.isFinite(n))) return null
  const words = (s: string) => s.split(' ').filter(Boolean)
  return {
    lichessId,
    fen,
    moves,
    rating: numbers[0],
    ratingDeviation: numbers[1],
    popularity: numbers[2],
    nbPlays: numbers[3],
    themes: words(themes ?? ''),
    openingTags: words(openingTags ?? ''),
  }
}

export interface SamplerOptions {
  minRating: number
  maxRating: number
  minPopularity: number
  minPlays: number
  maxDeviation: number
  // Most puzzles kept per rating band (100 points) and main theme.
  perBucket: number
  limit: number
}

const BAND = 100

// Picks the beginner cut while the file streams by. The file is sorted by PuzzleId (random), so
// the first puzzles that fit a bucket are a fair sample of it. A puzzle's bucket is its first
// theme of the catalog (or "other"): without the cap, forks and mates in one would fill the cut.
export class PuzzleSampler {
  private readonly counts = new Map<string, number>()
  private kept = 0

  constructor(private readonly options: SamplerOptions) {}

  get full(): boolean {
    return this.kept >= this.options.limit
  }

  get total(): number {
    return this.kept
  }

  buckets(): Map<string, number> {
    return new Map(this.counts)
  }

  accept(row: LichessPuzzleRow): boolean {
    const o = this.options
    if (this.full) return false
    if (row.rating < o.minRating || row.rating > o.maxRating) return false
    if (row.popularity < o.minPopularity || row.nbPlays < o.minPlays || row.ratingDeviation > o.maxDeviation) return false
    const theme = PUZZLE_THEMES.find((t) => row.themes.includes(t)) ?? 'other'
    const key = `${Math.floor(row.rating / BAND) * BAND}:${theme}`
    const count = this.counts.get(key) ?? 0
    if (count >= o.perBucket) return false
    this.counts.set(key, count + 1)
    this.kept++
    return true
  }
}
