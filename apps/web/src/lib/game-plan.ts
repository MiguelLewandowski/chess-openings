import { LESSON_NEXT_MAX_STEPS } from '@chess-openings/domain'
import type { Locale } from '@/i18n/locales'
import { castleSide } from './lesson-closing'
import { sanToLanguage, sanToWords } from './notation-words'
import { sideToMove, type Ply, type SparringColor } from './sparring'

// The plan a game was opened with ("Play from here", at the end of a line): the lesson's next moves, in
// English letters. Only the moves travel in the address: the page writes the words, so a link can
// never put a text of its own on the screen.
const SAN = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/

export const planParam = (steps: { san: string }[]): string => steps.map(({ san }) => san).join(',')

export function readPlan(param: string | undefined): string[] {
  const moves = param?.split(',') ?? []
  return moves.length <= LESSON_NEXT_MAX_STEPS && moves.every((san) => SAN.test(san)) ? moves : []
}

// On a phone the plan stands where the list of moves goes, so it gives the place back after a while,
// even when the game went another way.
const PHONE_TURNS = 6

export interface PlanStep {
  san: string
  done: boolean
}

// The same piece on the same square is the same step, however it got there.
const aim = (san: string) => castleSide(san) ?? `${/^[KQRBN]/.exec(san)?.[0] ?? 'P'}${/[a-h][1-8](?=(?:=[QRBN])?[+#]?$)/.exec(san)?.[0]}`

export function planNow(plan: string[], plies: Ply[], player: SparringColor): { steps: PlanStep[]; onPhone: boolean } {
  const played = plies.flatMap((ply, i) => (i > 0 && ply.san && sideToMove(plies[i - 1].fen) === player ? [aim(ply.san)] : []))
  const steps = plan.map((san) => ({ san, done: played.includes(aim(san)) }))
  return { steps, onPhone: played.length < PHONE_TURNS && steps.some((step) => !step.done) }
}

export const stepWords = (san: string, castle: Record<'castle' | 'castleLong', string>, locale: Locale): string => {
  const side = castleSide(san)
  return side ? castle[side] : sanToWords(sanToLanguage(san.replace(/[+#]$/, ''), locale), locale)
}
