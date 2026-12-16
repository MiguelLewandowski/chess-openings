'use client'

import Link from 'next/link'
import { Flame } from 'lucide-react'
import type { TodaySummary } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { GoalRing } from './GoalRing'

// The day at the top of every page: the goal ring and the streak, one tap from the dashboard.
export function TodayBadge({ today, compact = false, className }: { today: TodaySummary; compact?: boolean; className?: string }) {
  const { t, locale } = useI18n()
  const { dailyGoal, streak } = today
  const label = format(t.habit.goal.ring, { xp: formatNumber(locale, dailyGoal.xp), goal: formatNumber(locale, dailyGoal.goal) })

  return (
    <Link
      href="/painel"
      aria-label={`${label} · ${t.today.margin.streak}: ${formatNumber(locale, streak)}`}
      title={label}
      className={cn('inline-flex items-center gap-2 rounded-[8px] no-underline hover:bg-surface-sunken transition-colors', compact ? 'p-1' : 'px-2 py-1.5', className)}
    >
      <GoalRing ratio={dailyGoal.ratio} size={compact ? 30 : 32} stroke={3.5} label={label}>
        {dailyGoal.reached && <span className="text-caption font-bold text-reward-strong">✓</span>}
      </GoalRing>
      {!compact && (
        <span className="text-caption font-semibold text-ink-700 tabular-nums whitespace-nowrap">
          {dailyGoal.reached ? formatNumber(locale, dailyGoal.xp) : `${formatNumber(locale, dailyGoal.xp)}/${formatNumber(locale, dailyGoal.goal)}`} XP
        </span>
      )}
      <span className={cn('inline-flex items-center gap-0.5 text-caption font-semibold tabular-nums', streak > 0 ? 'text-reward-strong' : 'text-ink-500')}>
        <Flame className="h-4 w-4" aria-hidden />
        {formatNumber(locale, streak)}
      </span>
    </Link>
  )
}
