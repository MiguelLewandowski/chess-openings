'use client'

import { useEffect, useState } from 'react'
import { Award, Flame, ShieldCheck, Sparkles } from 'lucide-react'
import type { CompletionCelebration, LevelProgress } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { sounds } from '@/lib/sound'
import { useGameStore } from '@/store/GameStore'
import { useCountUp } from '@/hooks/useCountUp'
import { celebrationHighlights, closingProgress, levelShare, xpParts, xpRule, type XpPart } from '@/lib/celebration'
import { GoalRing } from './GoalRing'

// "Combo ×3" beside the run's counters, from the second right move in a row. It bumps on each
// new move; with reduced motion the warmer colour from 4 on carries the change.
export function ComboChip({ className }: { className?: string }) {
  const combo = useGameStore((s) => s.combo)
  const { t, locale } = useI18n()
  if (combo < 2) return null

  return (
    <span
      key={combo}
      title={t.habit.comboTitle}
      className={cn(
        'habit-bump inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums whitespace-nowrap',
        combo >= 4 ? 'bg-reward text-on-reward' : 'bg-reward-soft text-reward-strong',
        className,
      )}
    >
      <Flame className="h-3.5 w-3.5" aria-hidden />
      {format(t.habit.combo, { count: formatNumber(locale, combo) })}
    </span>
  )
}

// The bar of the current level, filling from where it was to where the run left it.
function LevelBar({ before, after }: { before: LevelProgress; after: LevelProgress }) {
  const levelUp = after.level > before.level
  const target = levelShare(after)
  const [share, setShare] = useState(levelUp ? 0 : levelShare(before))

  useEffect(() => {
    const id = requestAnimationFrame(() => setShare(target))
    return () => cancelAnimationFrame(id)
  }, [target])

  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
      <div className="habit-fill h-full rounded-full bg-reward" style={{ width: `${Math.round(share * 100)}%` }} />
    </div>
  )
}

// The XP the run earned, added up before the eyes, as the result's headline figure.
export function EarnedXp({ xp, className }: { xp: number; className?: string }) {
  const { t, locale } = useI18n()
  const shown = useCountUp(xp)
  return (
    <p className={cn('nb-ink text-[36px] leading-none text-reward-strong! tabular-nums whitespace-nowrap', className)} aria-label={format(t.chess.result.xp, { xp: formatNumber(locale, xp) })}>
      +{format(t.chess.result.xp, { xp: formatNumber(locale, shown) })}
    </p>
  )
}

// Under the result, only what changed now and matters: one line of progress (a new level, or
// the day's goal) and a milestone unlocked by this very run. The rest is in the details.
export function CelebrationSummary({ celebration }: { celebration: CompletionCelebration }) {
  const { t, locale } = useI18n()
  const h = t.habit.result
  const c = celebration
  const highlights = celebrationHighlights(c)
  const progress = closingProgress(c)
  const n = (value: number) => formatNumber(locale, value)

  // The fanfare is for the big moments; an ordinary line already got its chord.
  useEffect(() => {
    if (!highlights.fanfare) return
    const id = window.setTimeout(sounds.fanfare, 650)
    return () => window.clearTimeout(id)
  }, [highlights.fanfare])

  return (
    <>
      {progress.kind === 'levelUp' ? (
        <p className="mt-4 flex items-center gap-2 text-[17px] font-semibold text-reward-strong">
          <Sparkles className="h-5 w-5 shrink-0" aria-hidden />
          {format(h.levelUp, { level: n(progress.level) })}
        </p>
      ) : (
        <p className="mt-4 flex items-center gap-2.5 text-[17px] text-ink-700">
          <GoalRing ratio={progress.ratio} size={28} stroke={3} label={format(t.habit.goal.ring, { xp: n(progress.xp), goal: n(progress.goal) })}>
            {progress.reached && <span className="text-[13px] font-bold text-reward-strong" aria-hidden>✓</span>}
          </GoalRing>
          <span className={cn('font-semibold', progress.reached ? 'text-reward-strong' : 'text-ink-900')}>{progress.reached ? h.goalReached : h.goal}</span>
          <span className="tabular-nums text-ink-600">{format(h.goalProgress, { xp: n(progress.xp), goal: n(progress.goal) })}</span>
        </p>
      )}

      {c.newAchievements.length > 0 && (
        <p className="mt-2 flex items-start gap-2 text-[17px] leading-snug">
          <Award className="mt-0.5 h-5 w-5 shrink-0 text-reward-strong" aria-hidden />
          <span>
            <span className="font-semibold text-reward-strong">{plural(locale, c.newAchievements.length, h.newAchievement)}:</span>{' '}
            <span className="font-display font-semibold text-ink-900">{c.newAchievements.map((key) => t.habit.achievements.items[key].name).join(' · ')}</span>
          </span>
        </p>
      )}
    </>
  )
}

// Inside "see details": where the XP came from and how it is counted, the level, the streak and
// its protector, the course and when the line comes back.
export function CelebrationDetails({ celebration, nextReview }: { celebration: CompletionCelebration; nextReview: string | null }) {
  const { t, locale } = useI18n()
  const h = t.habit.result
  const c = celebration
  const label = (part: XpPart) => (part === 'perfect' || part === 'correction' || part === 'combo' ? h[part] : h.base[part])
  // The base first, then each bonus with a plus sign.
  const parts = xpParts(c.xpBreakdown).map(({ part, xp }, i) => `${label(part)} ${i > 0 ? '+' : ''}${formatNumber(locale, xp)}`)
  const rule = xpRule()
  const n = (value: number) => formatNumber(locale, value)

  return (
    <div className="flex flex-col gap-3">
      <p>
        {format(t.chess.result.xp, { xp: n(c.xpBreakdown.total) })}: {parts.join(' · ')}
        {c.earlyPractice && <> · {h.early}</>}
      </p>
      {nextReview && (
        <p>
          {t.chess.result.nextReview}: <span className="font-semibold text-ink-900">{nextReview}</span>
        </p>
      )}
      <div>
        <div className="flex items-center gap-3">
          <span className="font-semibold text-ink-700 whitespace-nowrap">{format(h.level, { level: n(c.levelAfter.level) })}</span>
          <LevelBar before={c.levelBefore} after={c.levelAfter} />
        </div>
        <p className="mt-1">{format(h.toNext, { xp: n(c.levelAfter.xpForNextLevel - c.levelAfter.xpIntoLevel), level: n(c.levelAfter.level + 1) })}</p>
      </div>
      <p className="inline-flex items-center gap-1.5">
        <Flame className="h-4 w-4 text-reward" aria-hidden />
        {plural(locale, c.streak, h.streak)}
      </p>
      {(c.earnedFreeze || c.usedFreezes > 0) && (
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden />
          {c.earnedFreeze ? h.freezeEarned : plural(locale, c.usedFreezes, h.freezeUsed)}
        </p>
      )}
      {c.course.totalLessons > 0 && (
        <p>
          {format(h.course, { done: n(c.course.completedLessons), total: n(c.course.totalLessons) })}
          {' · '}
          {formatNumber(locale, c.course.completedLessons / c.course.totalLessons, { style: 'percent' })}
        </p>
      )}
      <div>
        <p className="font-semibold text-ink-700">{h.rule.title}</p>
        <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5">
          <li>{format(h.rule.new, { max: n(rule.newMax), base: n(rule.newBase), perfect: n(rule.perfect) })}</li>
          <li>{format(h.rule.hardReview, { max: n(rule.hardMax) })}</li>
          <li>{format(h.rule.firmReview, { max: n(rule.firmMax) })}</li>
          <li>{format(h.rule.correction, { count: n(rule.corrected) })}</li>
          <li>{format(h.rule.extras, { combo: n(rule.comboMax) })}</li>
        </ul>
      </div>
    </div>
  )
}
