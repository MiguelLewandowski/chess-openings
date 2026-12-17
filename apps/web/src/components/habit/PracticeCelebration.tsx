'use client'

import { useEffect, useState } from 'react'
import { Flame, ShieldCheck } from 'lucide-react'
import type { CompletionCelebration, LevelProgress } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { sounds } from '@/lib/sound'
import { useGameStore } from '@/store/GameStore'
import { useCountUp } from '@/hooks/useCountUp'
import { celebrationHighlights, levelShare, xpParts, xpRule, type XpPart } from '@/lib/celebration'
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
        'habit-bump inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-bold tabular-nums whitespace-nowrap',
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

// What the result screen celebrates once the run is recorded: the XP being added up, where it
// came from, the level, the day's goal, the streak, the course and any new milestone.
export function PracticeCelebration({ celebration, nextReview }: { celebration: CompletionCelebration; nextReview: string | null }) {
  const { t, locale } = useI18n()
  const h = t.habit.result
  const c = celebration
  const xp = useCountUp(c.xpBreakdown.total)
  const highlights = celebrationHighlights(c)
  const levelUp = c.levelAfter.level > c.levelBefore.level

  // The fanfare is for the big moments; an ordinary line already got its chord.
  useEffect(() => {
    if (!highlights.fanfare) return
    const id = window.setTimeout(sounds.fanfare, 650)
    return () => window.clearTimeout(id)
  }, [highlights.fanfare])

  const label = (part: XpPart) => (part === 'perfect' || part === 'correction' || part === 'combo' ? h[part] : h.base[part])
  // The base first, then each bonus with a plus sign.
  const parts = xpParts(c.xpBreakdown).map(({ part, xp }, i) => `${label(part)} ${i > 0 ? '+' : ''}${formatNumber(locale, xp)}`)
  const rule = xpRule()
  const n = (value: number) => formatNumber(locale, value)

  return (
    <div className="mt-6 flex flex-col gap-5">
      <dl className={cn('grid gap-x-8', nextReview ? 'grid-cols-2' : 'grid-cols-1')}>
        <div>
          <dt className="text-caption text-ink-500">{t.chess.result.earned}</dt>
          <dd className="nb-ink text-[36px] leading-tight text-reward-strong! tabular-nums" aria-label={format(t.chess.result.xp, { xp: formatNumber(locale, c.xpBreakdown.total) })}>
            +{format(t.chess.result.xp, { xp: formatNumber(locale, xp) })}
          </dd>
          <dd className="text-caption text-ink-500 mt-0.5">{parts.join(' · ')}</dd>
          {c.earlyPractice && <dd className="text-caption text-ink-500">{h.early}</dd>}
          <dd className="text-caption text-ink-500">
            <details>
              <summary className="cursor-pointer underline decoration-dotted underline-offset-2 hover:text-ink-700">{h.rule.title}</summary>
              <ul className="mt-1 flex flex-col gap-0.5">
                <li>{format(h.rule.new, { max: n(rule.newMax), base: n(rule.newBase), perfect: n(rule.perfect) })}</li>
                <li>{format(h.rule.hardReview, { max: n(rule.hardMax) })}</li>
                <li>{format(h.rule.firmReview, { max: n(rule.firmMax) })}</li>
                <li>{format(h.rule.correction, { count: n(rule.corrected) })}</li>
                <li>{format(h.rule.extras, { combo: n(rule.comboMax) })}</li>
              </ul>
            </details>
          </dd>
        </div>
        {nextReview && (
          <div>
            <dt className="text-caption text-ink-500">{t.chess.result.nextReview}</dt>
            <dd className="font-display font-semibold text-[26px] leading-tight text-ink-900">{nextReview}</dd>
          </div>
        )}
      </dl>

      <div>
        <div className="flex items-center gap-3">
          <span className="text-caption font-semibold text-ink-700 whitespace-nowrap">{format(h.level, { level: formatNumber(locale, c.levelAfter.level) })}</span>
          <LevelBar before={c.levelBefore} after={c.levelAfter} />
        </div>
        {levelUp ? (
          <p className="mt-2">
            <span className="nb-stamp habit-stamp-in !text-reward-strong">{format(h.levelUp, { level: formatNumber(locale, c.levelAfter.level) })}</span>
          </p>
        ) : (
          <p className="mt-1 text-caption text-ink-500">
            {format(h.toNext, {
              xp: formatNumber(locale, c.levelAfter.xpForNextLevel - c.levelAfter.xpIntoLevel),
              level: formatNumber(locale, c.levelAfter.level + 1),
            })}
          </p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <GoalRing
          ratio={c.dailyGoal.ratio}
          size={40}
          label={format(t.habit.goal.ring, { xp: formatNumber(locale, c.dailyGoal.xp), goal: formatNumber(locale, c.dailyGoal.goal) })}
        >
          {c.dailyGoal.reached && <span className="text-caption font-bold text-reward-strong">✓</span>}
        </GoalRing>
        <div className="min-w-0">
          <p className={cn('text-caption font-semibold', c.dailyGoal.reached ? 'text-reward-strong' : 'text-ink-900')}>
            {c.dailyGoal.reached ? h.goalReached : h.goal}
          </p>
          <p className="text-caption text-ink-500 tabular-nums">
            {format(c.dailyGoal.reached ? t.habit.goal.over : h.goalProgress, { xp: formatNumber(locale, c.dailyGoal.xp), goal: formatNumber(locale, c.dailyGoal.goal) })}
          </p>
        </div>
        <p className="ml-auto inline-flex items-center gap-1 text-caption font-semibold text-ink-900 whitespace-nowrap">
          <Flame className="h-4 w-4 text-reward" aria-hidden />
          {plural(locale, c.streak, h.streak)}
        </p>
      </div>

      {(c.earnedFreeze || c.usedFreezes > 0) && (
        <p className="flex items-start gap-2 text-caption text-ink-700">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
          {c.earnedFreeze ? h.freezeEarned : plural(locale, c.usedFreezes, h.freezeUsed)}
        </p>
      )}

      {c.course.totalLessons > 0 && (
        <div>
          <p className="text-caption text-ink-700">
            {format(h.course, { done: formatNumber(locale, c.course.completedLessons), total: formatNumber(locale, c.course.totalLessons) })}
            {' · '}
            {formatNumber(locale, c.course.completedLessons / c.course.totalLessons, { style: 'percent' })}
          </p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-sunken" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round((c.course.completedLessons / c.course.totalLessons) * 100)}%` }} />
          </div>
        </div>
      )}

      {c.newAchievements.length > 0 && (
        <div className="rounded-[10px] border border-reward/40 bg-reward-subtle px-4 py-3">
          <span className="nb-stamp habit-stamp-in !text-reward-strong">{plural(locale, c.newAchievements.length, h.newAchievement)}</span>
          <ul className="mt-2 flex flex-col gap-1.5">
            {c.newAchievements.map((key) => (
              <li key={key}>
                <span className="font-display font-semibold text-[19px] leading-tight text-ink-900">{t.habit.achievements.items[key].name}</span>
                <span className="text-caption text-ink-600"> · {t.habit.achievements.items[key].detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
