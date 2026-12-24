import { Prisma } from '@prisma/client'
import { alternativesTo, positionKey, type MeasuredMove, type MoveAlternatives } from '@chess-openings/domain'
import type { PrismaService } from '../prisma.service'
import { normalizeAlternatives } from '../move-alternatives'
import { canonical } from './content-in-place'

// A position where the student moves, with every move measured there: how often it is played
// (0–1) and its evaluation in pawns from the student's side. `pv` starts with the move itself.
export interface MeasuredPosition {
  fen: string
  moves: { san: string; share: number; eval: number; pv: string[] }[]
}

export interface AlternativesChange {
  moveId: string
  label: string
  alternatives: MoveAlternatives | null
}

export interface AlternativesPlan {
  course: string
  changes: AlternativesChange[]
  // Moves of the student with alternatives after the update, and the ones not measured.
  filled: number
  unmeasured: number
}

// Fills Move.alternatives of the courses already in the database from measurements made
// offline. Only that column is written, so ids and progress stay as they are. The tutorials are
// left out: they start in the same position as an opening, but teach something else.
export async function planAlternatives(prisma: PrismaService, positions: MeasuredPosition[], slug?: string): Promise<AlternativesPlan[]> {
  const measured = new Map(positions.map((p) => [positionKey(p.fen), p]))
  const openings = await prisma.opening.findMany({
    where: { isTutorial: false, slug },
    orderBy: { slug: 'asc' },
    select: {
      slug: true,
      lessons: {
        orderBy: { order: 'asc' },
        select: {
          title: true,
          exercises: {
            orderBy: { id: 'asc' },
            select: {
              title: true,
              initialFen: true,
              moves: { orderBy: { id: 'asc' }, select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, alternatives: true } },
            },
          },
        },
      },
    },
  })

  return openings.map((opening) => {
    const plan: AlternativesPlan = { course: opening.slug, changes: [], filled: 0, unmeasured: 0 }
    for (const lesson of opening.lessons) {
      for (const exercise of lesson.exercises) {
        const fenOf = new Map(exercise.moves.map((m) => [m.id, m.fen]))
        for (const move of exercise.moves) {
          if (move.isOpponentResponse) continue
          const fen = move.parentId ? fenOf.get(move.parentId) : exercise.initialFen
          const position = fen ? measured.get(positionKey(fen)) : undefined
          const book = position?.moves.find((m) => m.san === move.san)
          if (!position || !book || !fen) {
            plan.unmeasured++
            continue
          }
          const found = alternativesTo(measuredMove(book), position.moves.map(measuredMove))
          const alternatives = found && normalizeAlternatives(fen, found)
          if (alternatives) plan.filled++
          if (canonical(alternatives) === canonical(move.alternatives)) continue
          plan.changes.push({ moveId: move.id, label: `${lesson.title} › ${exercise.title} › ${move.san}`, alternatives })
        }
      }
    }
    return plan
  })
}

const measuredMove = ({ san, share, eval: evaluation, pv }: MeasuredPosition['moves'][number]): MeasuredMove => ({
  san,
  share,
  evaluation,
  line: pv.slice(1),
})

export async function applyAlternatives(prisma: PrismaService, plans: AlternativesPlan[]): Promise<void> {
  // Many moves share the same value (the first moves of every lesson), so one update each value.
  const idsByValue = new Map<string, string[]>()
  for (const change of plans.flatMap((p) => p.changes)) {
    const value = canonical(change.alternatives)
    idsByValue.set(value, [...(idsByValue.get(value) ?? []), change.moveId])
  }
  await prisma.$transaction(
    async (tx) => {
      for (const [value, ids] of idsByValue) {
        await tx.move.updateMany({ where: { id: { in: ids } }, data: { alternatives: value === 'null' ? Prisma.DbNull : JSON.parse(value) } })
      }
    },
    { timeout: 120_000 },
  )
}
