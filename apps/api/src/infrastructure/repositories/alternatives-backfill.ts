import { SHARE_MIN_GAMES, alternativesTo, parseMoveAlternatives, popularMistakes, positionKey, type MeasuredMove, type MoveAlternatives, type PopularMistake } from '@chess-openings/domain'
import type { PrismaService } from '../prisma.service'
import { normalizeAlternatives } from '../move-alternatives'
import { canonical } from './content-in-place'

// A position of the course with the moves measured in it: how often each is played (0–1) and, where
// the student moves, its evaluation in pawns from their side. `pv` starts with the move itself.
export interface MeasuredPosition {
  fen: string
  // How many games the shares come from. Too few (SHARE_MIN_GAMES) and they are not kept.
  games?: number
  moves: { san: string; share: number; eval?: number; pv?: string[] }[]
  // Ready for each of the course's moves (pnpm lessons:measure): no evaluation is needed then.
  answers?: Record<string, MoveAlternatives>
}

export interface MeasuredValues {
  alternatives: MoveAlternatives | null
  share: number | null
}

export interface AlternativesChange extends MeasuredValues {
  moveId: string
  label: string
}

export interface AlternativesPlan {
  course: string
  changes: AlternativesChange[]
  // After the update: the student's moves with their alternatives measured (even when there is nothing
  // to tell) and the ones without, and the mistakes less than a pawn they show for the first time.
  measured: number
  unmeasured: number
  newSlips: number
  // The other side's moves with and without how often they are played.
  repliesWithShare: number
  repliesWithout: number
}

// Fills Move.alternatives and Move.share of the courses already in the database from measurements
// made offline. Only those columns are written, so ids and progress stay as they are, and a reason
// somebody wrote (`why`) is carried over. A move nobody measured keeps what it has. The tutorials are
// left out unless named by slug: they start in the same position as an opening, but teach something else.
export async function planAlternatives(prisma: PrismaService, positions: MeasuredPosition[], slug?: string): Promise<AlternativesPlan[]> {
  const measured = new Map(positions.map((p) => [positionKey(p.fen), p]))
  const openings = await prisma.opening.findMany({
    where: slug ? { slug } : { isTutorial: false },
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
              moves: { orderBy: { id: 'asc' }, select: { id: true, parentId: true, san: true, fen: true, isOpponentResponse: true, alternatives: true, share: true } },
            },
          },
        },
      },
    },
  })

  return openings.map((opening) => {
    const plan: AlternativesPlan = { course: opening.slug, changes: [], measured: 0, unmeasured: 0, newSlips: 0, repliesWithShare: 0, repliesWithout: 0 }
    for (const lesson of opening.lessons) {
      for (const exercise of lesson.exercises) {
        const fenOf = new Map(exercise.moves.map((m) => [m.id, m.fen]))
        for (const move of exercise.moves) {
          const fen = move.parentId ? fenOf.get(move.parentId) : exercise.initialFen
          const position = fen ? measured.get(positionKey(fen)) : undefined
          const own = position?.moves.find((m) => m.san === move.san)
          const stored = parseMoveAlternatives(move.alternatives)
          const share = position && own ? knownShare(position, own.share) : move.share
          let alternatives = stored
          if (move.isOpponentResponse) {
            if (share === null) plan.repliesWithout++
            else plan.repliesWithShare++
          } else if (fen && position?.answers?.[move.san]) {
            alternatives = withReasons(normalizeAlternatives(fen, position.answers[move.san]), stored)
            plan.measured++
          } else if (fen && position && own && isEvaluated(own)) {
            const others = position.moves.filter(isEvaluated).map(measuredMove)
            alternatives = withReasons(normalizeAlternatives(fen, alternativesTo(measuredMove(own), others)), stored)
            plan.measured++
          } else if (stored) plan.measured++
          else plan.unmeasured++

          if (canonical(alternatives) === canonical(move.alternatives) && share === move.share) continue
          plan.newSlips += (alternatives?.slip?.length ?? 0) - (stored?.slip?.length ?? 0)
          plan.changes.push({ moveId: move.id, label: `${lesson.title} › ${exercise.title} › ${move.san}`, alternatives, share })
        }
      }
    }
    return plan
  })
}

const knownShare = ({ games }: MeasuredPosition, share: number): number | null =>
  games !== undefined && games < SHARE_MIN_GAMES ? null : Number(share.toFixed(3))

type EvaluatedMove = MeasuredPosition['moves'][number] & { eval: number; pv: string[] }
const isEvaluated = (move: MeasuredPosition['moves'][number]): move is EvaluatedMove => move.eval !== undefined && move.pv !== undefined

const measuredMove = ({ san, share, eval: evaluation, pv }: EvaluatedMove): MeasuredMove => ({ san, share, evaluation, line: pv.slice(1) })

function withReasons(alternatives: MoveAlternatives, stored: MoveAlternatives | null): MoveAlternatives {
  const reasons = new Map((stored ? popularMistakes(stored) : []).flatMap(({ san, why }) => (why ? [[san, why] as const] : [])))
  const explained = (mistake: PopularMistake): PopularMistake => {
    const why = mistake.why ?? reasons.get(mistake.san)
    return why ? { ...mistake, why } : mistake
  }
  const { also, miss, slip } = alternatives
  return { also, miss: miss.map(explained), ...(slip ? { slip: slip.map(explained) } : {}) }
}

const ROWS_PER_UPDATE = 1000

// One statement for many rows: against a remote database an update per value outlives the
// transaction.
export async function applyAlternatives(prisma: PrismaService, plans: AlternativesPlan[]): Promise<void> {
  const rows = plans.flatMap((p) => p.changes).map(({ moveId, alternatives, share }) => ({ id: moveId, alternatives, share }))
  await prisma.$transaction(
    async (tx) => {
      for (let i = 0; i < rows.length; i += ROWS_PER_UPDATE) {
        const chunk = JSON.stringify(rows.slice(i, i + ROWS_PER_UPDATE))
        await tx.$executeRaw`
          UPDATE "Move" AS m SET "alternatives" = v."alternatives", "share" = v."share"
          FROM jsonb_to_recordset(${chunk}::jsonb) AS v("id" text, "alternatives" jsonb, "share" double precision)
          WHERE m."id" = v."id"`
      }
    },
    { timeout: 120_000 },
  )
}
