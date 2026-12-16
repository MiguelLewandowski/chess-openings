import {
  Award,
  BookCheck,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Crown,
  Goal,
  Hourglass,
  Library,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import type { AchievementKey } from '@chess-openings/domain'
import { cn } from '@/lib/cn'

const ICONS: Record<AchievementKey, LucideIcon> = {
  'first-lesson': BookOpen,
  'streak-3': CalendarCheck,
  'perfect-run': Target,
  'daily-goal': Goal,
  'pomodoro-1': Timer,
  'streak-7': CalendarDays,
  'lessons-10': BookMarked,
  'level-5': Award,
  'course-finished': BookCheck,
  'streak-30': CalendarRange,
  'lessons-50': Library,
  'pomodoro-10': Hourglass,
  'level-10': Crown,
}

// A milestone as a brass medal; `locked` leaves the empty socket. Decorative: the name beside it
// carries the meaning.
export function AchievementMedal({ achievement, locked = false, size = 56, className }: { achievement: AchievementKey; locked?: boolean; size?: number; className?: string }) {
  const Icon = ICONS[achievement]
  return (
    <span aria-hidden data-locked={locked || undefined} className={cn('medal', className)} style={{ '--medal': `${size}px` } as CSSProperties}>
      <Icon strokeWidth={1.8} />
    </span>
  )
}
