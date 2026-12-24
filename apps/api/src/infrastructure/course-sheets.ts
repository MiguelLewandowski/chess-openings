import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { isReplies, readCourseSheet, sansOf, type CourseSheet, type CoverMoveSummary } from '@chess-openings/domain'
import type { PrismaService } from './prisma.service'

// The sheets of the house courses, one per slug. A partner's course keeps its own next to its PGN:
// this repository is public.
export const SHEETS_DIR = 'content/fichas'

export const sheetPath = (slug: string, dir = SHEETS_DIR): string => join(dir, `${slug}.json`)

export const sheetSlugs = (dir = SHEETS_DIR): string[] =>
  readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length))
    .sort()

export class CourseSheetError extends Error {}

// The file, checked: the text by the domain's rules, the cover line by playing it.
export function loadCourseSheet(path: string): CourseSheet {
  if (!existsSync(path)) throw new CourseSheetError(`o curso não tem ficha (falta ${path})`)
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    throw new CourseSheetError(`${path} não é um JSON válido`)
  }
  const { sheet, problems } = readCourseSheet(raw)
  if (!sheet) throw new CourseSheetError(`${path}: ${problems.join('; ')}`)
  if (sheet.cover && !coverMoves(sheet.cover, 'white')) throw new CourseSheetError(`${path}: a linha da capa tem lance impossível: ${sheet.cover}`)
  return sheet
}

const columnsOf = ({ promise, audience, outcomes, cover, replies }: CourseSheet) => ({ description: promise, audience, outcomes, coverLine: cover, replies })
type SheetColumns = ReturnType<typeof columnsOf>

export interface SheetChange {
  openingId: string
  // The columns the sheet changes, by name.
  changes: { column: string; before: string; after: string }[]
  data: SheetColumns
}

// Null when there is no course with this slug in the database.
export async function planCourseSheet(prisma: PrismaService, slug: string, sheet: CourseSheet): Promise<SheetChange | null> {
  const stored = await prisma.opening.findUnique({ where: { slug }, select: { id: true, description: true, audience: true, outcomes: true, coverLine: true, replies: true } })
  if (!stored) return null
  const data = columnsOf(sheet)
  const text = (value: unknown): string => {
    if (Array.isArray(value)) return value.join(' / ')
    // The database gives the keys back in its own order.
    if (isReplies(value)) return Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([reply, share]) => `${reply} ${share}%`).join(', ')
    return typeof value === 'string' ? value : ''
  }
  const changes = (Object.keys(data) as (keyof SheetColumns)[])
    .map((column) => ({ column, before: text(stored[column]), after: text(data[column]) }))
    .filter(({ before, after }) => before !== after)
  return { openingId: stored.id, changes, data }
}

export async function writeCourseSheet(prisma: PrismaService, openingId: string, sheet: CourseSheet): Promise<void> {
  await prisma.opening.update({ where: { id: openingId }, data: columnsOf(sheet) })
}

// The line of a cover as the shelf reads it. Null when a move of it cannot be played.
export function coverMoves(line: string, side: 'white' | 'black'): CoverMoveSummary[] | null {
  const game = new Chess()
  const moves: CoverMoveSummary[] = []
  try {
    for (const san of sansOf(line)) {
      const turn = game.turn() === 'w' ? 'white' : 'black'
      const { san: played } = game.move(san)
      const id = String(moves.length)
      moves.push({ id, san: played, fen: game.fen(), parentId: moves[moves.length - 1]?.id ?? null, isOpponentResponse: turn !== side })
    }
  } catch {
    return null
  }
  return moves.length > 0 ? moves : null
}
