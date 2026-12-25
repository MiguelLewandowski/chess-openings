import { Injectable } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { parseCountedMoves, parseMoveFacts, type PositionAnswer, type PositionFrequency, type PositionTable, type RatingBand } from '@chess-openings/domain'
import { PrismaService } from './prisma.service'
import { TtlCache } from './services/game-source-http'

const BATCH = 500
const KEPT_MS = 10 * 60_000

// What people play in each position and what each move costs, as the import left it.
@Injectable()
export class PositionTableQuery {
  // A whole band is about a thousand small rows, the same for everybody, read on every visit to the
  // repertoire. The promise is what is kept, so visitors arriving together share one query.
  private readonly bands = new TtlCache<Promise<BandFrequencies>>(KEPT_MS)

  constructor(private readonly prisma: PrismaService) {}

  frequencies(band: RatingBand): Promise<BandFrequencies> {
    const kept = this.bands.get(band)
    if (kept) return kept
    const read = this.readBand(band)
    this.bands.set(band, read)
    // Neither a failure nor an empty table is kept: the import may be about to run.
    read.then(({ positions }) => positions.size === 0 && this.bands.delete(band)).catch(() => this.bands.delete(band))
    return read
  }

  async answers(keys: readonly string[]): Promise<PositionAnswer[]> {
    const rows = await this.prisma.positionAnswer.findMany({ where: { key: { in: [...keys] } }, orderBy: [{ loss: 'asc' }, { san: 'asc' }] })
    return rows.map(({ key, san, loss, reply, facts }) => ({ key, san, loss, reply, facts: parseMoveFacts(facts) ?? [] }))
  }

  private async readBand(band: RatingBand): Promise<BandFrequencies> {
    const rows = await this.prisma.positionFrequency.findMany({ where: { band } })
    const positions = new Map<string, PositionFrequency>()
    let readAt: Date | null = null
    for (const row of rows) {
      const moves = parseCountedMoves(row.moves)
      if (!moves) continue
      positions.set(row.key, { key: row.key, games: Number(row.games), cost: row.cost, moves })
      // The oldest one: "read on" must be true of every number on the page.
      if (!readAt || row.readAt < readAt) readAt = row.readAt
    }
    return { positions, readAt }
  }
}

export interface BandFrequencies {
  positions: ReadonlyMap<string, PositionFrequency>
  readAt: Date | null
}

// Adds what is new and replaces what was already there, so it can run again and a table of a few
// positions does not take the others away.
export async function storePositionTable(prisma: Pick<PrismaService, '$transaction' | '$executeRaw'>, table: PositionTable): Promise<void> {
  const readAt = new Date(table.readAt)
  const writes = [
    ...batches(table.positions).map(
      (rows) => prisma.$executeRaw`
        INSERT INTO "PositionFrequency" ("key", "band", "games", "cost", "moves", "readAt")
        VALUES ${Prisma.join(rows.map((p) => Prisma.sql`(${p.key}, ${p.band}::"RatingBand", ${p.games}, ${p.cost}, ${JSON.stringify(p.moves)}::jsonb, ${readAt})`))}
        ON CONFLICT ("key", "band") DO UPDATE SET
          "games" = EXCLUDED."games", "moves" = EXCLUDED."moves", "cost" = EXCLUDED."cost", "readAt" = EXCLUDED."readAt"`,
    ),
    ...batches(table.answers).map(
      (rows) => prisma.$executeRaw`
        INSERT INTO "PositionAnswer" ("key", "san", "loss", "reply", "facts", "readAt")
        VALUES ${Prisma.join(rows.map((a) => Prisma.sql`(${a.key}, ${a.san}, ${a.loss}, ${a.reply}, ${JSON.stringify(a.facts)}::jsonb, ${readAt})`))}
        ON CONFLICT ("key", "san") DO UPDATE SET
          "loss" = EXCLUDED."loss", "reply" = EXCLUDED."reply", "facts" = EXCLUDED."facts", "readAt" = EXCLUDED."readAt"`,
    ),
  ]
  // All or nothing: half a table shows wrong odds.
  await prisma.$transaction(writes)
}

function batches<T>(rows: readonly T[]): T[][] {
  return Array.from({ length: Math.ceil(rows.length / BATCH) }, (_, i) => rows.slice(i * BATCH, (i + 1) * BATCH))
}
