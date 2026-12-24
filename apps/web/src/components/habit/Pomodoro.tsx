'use client'

import { Suspense, lazy, useState } from 'react'
import { Coffee, Timer, X } from 'lucide-react'
import type { PomodoroSettings } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { formatClock, remainingMs, startFocus, IDLE } from '@/lib/pomodoro'
import {
  savePomodoroState,
  useNow,
  usePomodoroSettings,
  usePomodoroState,
} from '@/lib/pomodoro-store'

export function startPomodoro(settings: PomodoroSettings) {
  savePomodoroState(startFocus(settings, Date.now()))
  // Asked on the click that starts it (a user gesture); only then can the end be announced
  // while the tab is in the background. Refusing changes nothing else.
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
}

// If its file does not come, the clock still counts and the next page picks up the finished focus.
const Engine = lazy(() =>
  import('./PomodoroEngine').then(
    (file) => ({ default: file.PomodoroEngine }),
    () => ({ default: () => null }),
  ),
)

// The engine of the timer, mounted once in the shell. It comes with the first focus (most pages
// never run one) and stays, for the notice of the end shows when nothing runs any more.
export function PomodoroEngine() {
  const running = usePomodoroState().phase !== 'idle'
  const [wanted, setWanted] = useState(false)
  if (running && !wanted) setWanted(true)
  return (
    wanted && (
      <Suspense fallback={null}>
        <Engine />
      </Suspense>
    )
  )
}

export function PomodoroStartButton({ className, label, onStarted }: { className?: string; label?: string; onStarted?: () => void }) {
  const settings = usePomodoroSettings()
  const { t, locale } = useI18n()
  return (
    <button
      type="button"
      onClick={() => {
        startPomodoro(settings)
        onStarted?.()
      }}
      className={cn('inline-flex items-center gap-1.5 rounded-[8px] bg-accent px-3 py-1.5 text-caption font-semibold text-on-accent hover:bg-accent-hover', className)}
    >
      <Timer className="h-4 w-4" aria-hidden />
      {label ?? format(t.habit.pomodoro.start, { minutes: formatNumber(locale, settings.focusMinutes) })}
    </button>
  )
}

// The timer at the top of every page: a "Focus" button when idle, the time left while it runs
// (with the stop button). Discreet: one line, no movement besides the digits.
// `wood`: on the walnut of the menu and the phone's header, in discreet brass.
export function PomodoroChip({ compact = false, className, tone = 'paper' }: { compact?: boolean; className?: string; tone?: 'paper' | 'wood' }) {
  const wood = tone === 'wood'
  const state = usePomodoroState()
  const settings = usePomodoroSettings()
  const running = state.phase !== 'idle'
  const now = useNow(running)
  const { t, locale } = useI18n()
  const p = t.habit.pomodoro

  if (!running) {
    return (
      <button
        type="button"
        onClick={() => startPomodoro(settings)}
        title={format(p.startTitle, { minutes: formatNumber(locale, settings.focusMinutes) })}
        aria-label={format(p.startTitle, { minutes: formatNumber(locale, settings.focusMinutes) })}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-[6px] font-semibold transition-colors',
          wood
            ? 'text-caption text-brass-light ring-1 ring-inset ring-brass/45 hover:bg-white/10'
            : 'text-caption text-ink-600 hover:bg-surface-sunken hover:text-ink-900',
          compact ? (wood ? 'h-10 w-10 justify-center' : 'h-9 w-9 justify-center') : wood ? 'min-h-10 w-full justify-center px-3 py-2' : 'px-2 py-1.5',
          className,
        )}
      >
        <Timer className="h-4 w-4" aria-hidden />
        {!compact && `${p.startShort} ${formatNumber(locale, settings.focusMinutes)} min`}
      </button>
    )
  }

  const focus = state.phase === 'focus'
  const clock = formatClock(remainingMs(state, now))
  const phase = focus ? p.focus : p.pause
  const total = state.endsAt - state.startedAt
  const share = total > 0 ? 1 - remainingMs(state, now) / total : 1

  return (
    <span
      role="timer"
      aria-label={format(p.clock, { phase, clock })}
      className={cn(
        'relative inline-flex items-center gap-1.5 overflow-hidden rounded-[6px] border font-semibold tabular-nums',
        wood
          ? cn('text-caption border-brass/45 bg-white/[.06]', focus ? 'text-on-wood' : 'text-brass-light', !compact && 'w-full justify-center')
          : cn('text-caption', focus ? 'border-accent/40 bg-accent-subtle text-accent' : 'border-reward/50 bg-reward-subtle text-reward-strong'),
        compact ? 'pl-2 pr-1 py-1' : 'pl-2.5 pr-1 py-1',
        className,
      )}
    >
      {/* How much of the phase has gone, as a thin line at the bottom. */}
      <span aria-hidden className={cn('absolute bottom-0 left-0 h-[2px]', wood ? 'bg-brass' : focus ? 'bg-accent' : 'bg-reward')} style={{ width: `${Math.round(share * 100)}%` }} />
      {focus ? <Timer className="h-4 w-4" aria-hidden /> : <Coffee className="h-4 w-4" aria-hidden />}
      {!compact && <span>{phase}</span>}
      <span>{clock}</span>
      <button type="button" onClick={() => savePomodoroState(IDLE)} aria-label={p.stop} title={p.stop} className={cn('ml-0.5 h-6 w-6 rounded-full flex items-center justify-center', wood ? 'hover:bg-white/10' : 'hover:bg-surface-card/70')}>
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </span>
  )
}
