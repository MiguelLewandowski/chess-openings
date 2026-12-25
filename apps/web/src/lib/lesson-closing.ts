import { firstSentence, lessonPlanOf, type MoveSummary } from '@chess-openings/domain'
import { coachComment } from './coach-message'
import { coachVoice } from './coach-voice'

// What a lesson leaves at its end: the idea to keep, and why each of its moves is played, in one
// sentence each. Both come from the theory (the practice carries no comments), so the server
// reads them once and the end screen only picks.
export interface LessonIdeas {
  // The first sentence of the lesson's plan; null for a lesson without one (rules, endings).
  idea: string | null
  // The plan in full, for whoever opens the details.
  plan: string | null
  // The normal move, for a game where the idea never comes (see LessonNext).
  otherwise?: string | null
  // By the position after the move.
  reasons: Record<string, string>
}

export function lessonIdeas(theory: readonly Pick<MoveSummary, 'fen' | 'coachInsights'>[]): LessonIdeas {
  const reasons: Record<string, string> = {}
  let whole: string | null = null
  for (const move of theory) {
    const comment = coachComment(move)
    if (!comment) continue
    const plan = lessonPlanOf(comment)
    whole ??= plan
    // The plan is the lesson's, not a reason for its last move.
    const own = plan ? comment.replace(/\s+/g, ' ').slice(0, -plan.length).replace(/(Plano|Plan):\s*$/, '').trim() : comment
    if (own) reasons[move.fen] = firstSentence(own)
  }
  return { idea: whole && firstSentence(whole), plan: whole, reasons }
}

export const castleSide = (san: string): 'castle' | 'castleLong' | null => (san.startsWith('O-O-O') ? 'castleLong' : san.startsWith('O-O') ? 'castle' : null)

// What the author says of the move that mates. The title already says that it is mate.
const MATE_CRY = /^(?:xeque-?mate|mate|checkmate|¡?jaque mate)\s*[!.:,]\s*/i

export function mateWords(move: Pick<MoveSummary, 'coachInsights'>): string | null {
  const words = coachComment(move)?.replace(MATE_CRY, '').trim()
  return words ? words[0].toUpperCase() + coachVoice(words).said.slice(1) : null
}

export type ClosingInvite = 'email' | 'quick' | 'account' | 'play'

// One invitation at a time at the end of a lesson, the one that serves the student most first: the
// e-mail (asked once in an account's life), the cards due today, an account for a guest, a game.
const INVITES: readonly ClosingInvite[] = ['email', 'quick', 'account', 'play']

export function closingInvite(open: Partial<Record<ClosingInvite, boolean>>): ClosingInvite | null {
  return INVITES.find((invite) => open[invite]) ?? null
}
