import {
  COMBO_BONUS_MAX_XP,
  CORRECTED_MISTAKES_MAX,
  PERFECT_RUN_BONUS_XP,
  XP_PER_QUALITY_POINT,
  practiceXp,
  type CompletionCelebration,
  type LevelProgress,
  type PracticeKind,
  type PracticeXpBreakdown,
} from '@chess-openings/domain'
import { format, plural, type PluralForms } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'

// Which moments of a finished run deserve more than the ordinary chord.
export function celebrationHighlights(c: CompletionCelebration): { fanfare: boolean } {
  const levelUp = c.levelAfter.level > c.levelBefore.level
  return { fanfare: levelUp || Boolean(c.dailyGoal.reachedNow) || c.newAchievements.length > 0 || c.earnedFreeze }
}

export function levelShare({ xpIntoLevel, xpForNextLevel }: LevelProgress): number {
  return xpForNextLevel > 0 ? Math.min(1, xpIntoLevel / xpForNextLevel) : 1
}

export type XpPart = PracticeKind | 'perfect' | 'correction' | 'combo'

// "Where the XP came from": the base, named by the kind of run, then each bonus that paid.
export function xpParts(b: PracticeXpBreakdown): { part: XpPart; xp: number }[] {
  const parts: { part: XpPart; xp: number }[] = [{ part: b.kind, xp: b.base }]
  if (b.perfectBonus > 0) parts.push({ part: 'perfect', xp: b.perfectBonus })
  if (b.correctionBonus > 0) parts.push({ part: 'correction', xp: b.correctionBonus })
  if (b.comboBonus > 0) parts.push({ part: 'combo', xp: b.comboBonus })
  return parts
}

// The numbers the result screen uses to explain the XP rule, read from the domain.
export function xpRule() {
  return {
    newMax: practiceXp(5),
    newBase: 5 * XP_PER_QUALITY_POINT.new,
    perfect: PERFECT_RUN_BONUS_XP,
    hardMax: 5 * XP_PER_QUALITY_POINT.hardReview,
    firmMax: 5 * XP_PER_QUALITY_POINT.firmReview,
    corrected: CORRECTED_MISTAKES_MAX,
    comboMax: COMBO_BONUS_MAX_XP,
  }
}

export type ClosingProgress =
  | { kind: 'levelUp'; level: number }
  | { kind: 'goal'; xp: number; goal: number; ratio: number; reached: boolean }
  | null

// The one line of progress the end screen has room for: a new level when the run earned one,
// otherwise where the day's goal stands. The run that reaches the goal says so; the ones after it
// say nothing, since the day was already celebrated. The rest waits behind "see details".
export function closingProgress(c: CompletionCelebration): ClosingProgress {
  if (c.levelAfter.level > c.levelBefore.level) return { kind: 'levelUp', level: c.levelAfter.level }
  const { xp, goal, ratio, reached, reachedNow } = c.dailyGoal
  if (reached && !reachedNow) return null
  return { kind: 'goal', xp, goal, ratio, reached }
}

// What a bumpy run cost, naming only what happened ("1 dica.", not "0 erros e 1 dica."). A clean
// run says so in its title, so it gets no line.
export function runCost(
  m: { cost: string; mistakes: PluralForms; hints: PluralForms },
  locale: Locale,
  mistakes: number,
  hints: number,
): string | null {
  if (mistakes === 0 && hints === 0) return null
  if (mistakes > 0 && hints > 0) return format(m.cost, { mistakes: plural(locale, mistakes, m.mistakes), hints: plural(locale, hints, m.hints) })
  return `${mistakes > 0 ? plural(locale, mistakes, m.mistakes) : plural(locale, hints, m.hints)}.`
}
