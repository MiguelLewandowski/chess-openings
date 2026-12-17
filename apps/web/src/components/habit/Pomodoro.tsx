'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Coffee, Timer, X } from 'lucide-react'
import { POMODORO_BONUS_XP, type PomodoroOutcome, type PomodoroSettings } from '@chess-openings/domain'
import { finishPomodoroAction } from '@/app/actions/progress.actions'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { advancePomodoro, formatClock, remainingMs, startFocus, IDLE, type FinishedFocus } from '@/lib/pomodoro'
import {
  POMODORO_PRESETS,
  readPomodoroState,
  savePomodoroSettings,
  savePomodoroState,
  useNow,
  usePomodoroSettings,
  usePomodoroState,
} from '@/lib/pomodoro-store'
import { sounds } from '@/lib/sound'

type Notice = { kind: 'focus-done'; outcome: PomodoroOutcome | null; breakMinutes: number } | { kind: 'break-over' }

export function startPomodoro(settings: PomodoroSettings) {
  savePomodoroState(startFocus(settings, Date.now()))
  // Asked on the click that starts it (a user gesture); only then can the end be announced
  // while the tab is in the background. Refusing changes nothing else.
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission()
}

function notify(text: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  try {
    new Notification('Casa Philidor', { body: text, tag: 'pomodoro' })
  } catch {
    // Some browsers only notify from a service worker: the sound and the banner remain.
  }
}

// Runs the timer for the whole app (mounted once in the shell): moves it on with the clock, hands
// a finished focus to the API and tells the student, with a sound, a banner and, when the tab is
// in the background, a system notification.
export function PomodoroEngine() {
  const state = usePomodoroState()
  const running = state.phase !== 'idle'
  const [notice, setNotice] = useState<Notice | null>(null)
  const claimed = useRef<number | null>(null)
  const router = useRouter()
  const { t, locale } = useI18n()
  const p = t.habit.pomodoro
  // The texts and the router change identity on re-render; the timer reads the latest ones.
  const latest = useRef({ p, router })
  useEffect(() => {
    latest.current = { p, router }
  })

  useEffect(() => {
    if (!running) return
    const tick = () => {
      const { p: texts, router: nav } = latest.current
      // Read again from storage: another tab may already have moved it on.
      const current = readPomodoroState()
      const step = advancePomodoro(current, Date.now())
      if (step.state === current) return
      savePomodoroState(step.state)

      const finished: FinishedFocus | null = step.finishedFocus
      if (finished && claimed.current !== finished.startedAt) {
        claimed.current = finished.startedAt
        sounds.fanfare()
        const breakMinutes = current.breakMinutes
        void finishPomodoroAction(finished.startedAt, finished.endedAt)
          .catch(() => null)
          .then((outcome) => {
            setNotice({ kind: 'focus-done', outcome, breakMinutes })
            notify(outcome?.counted ? format(texts.counted, { xp: outcome.xpEarned, minutes: breakMinutes }) : format(texts.notCounted, { minutes: breakMinutes }))
            nav.refresh()
          })
      } else if (step.breakOver) {
        sounds.complete()
        setNotice({ kind: 'break-over' })
        notify(texts.breakOver)
      }
    }
    // Timestamps, not counting: a throttled background tab catches up on the next tick, and
    // coming back to the tab checks at once.
    const id = window.setInterval(tick, 1000)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [running])

  if (!notice) return null

  const text =
    notice.kind === 'break-over'
      ? p.breakOver
      : notice.outcome?.counted
        ? format(p.counted, { xp: formatNumber(locale, notice.outcome.xpEarned), minutes: formatNumber(locale, notice.breakMinutes) })
        : notice.outcome?.reason === 'no-practice'
          ? p.noPractice
          : format(p.notCounted, { minutes: formatNumber(locale, notice.breakMinutes) })

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rise-in">
      <div className={cn('flex items-start gap-3 rounded-[12px] border px-4 py-3 shadow-lg', notice.kind === 'focus-done' && notice.outcome?.counted ? 'border-reward/50 bg-reward-subtle' : 'border-border-default bg-surface-card')}>
        {notice.kind === 'break-over' ? <Timer className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden /> : <Coffee className="mt-0.5 h-5 w-5 shrink-0 text-reward-strong" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-ink-900">{text}</p>
          {notice.kind === 'focus-done' && notice.outcome && notice.outcome.newAchievements.length > 0 && (
            <p className="mt-1">
              {notice.outcome.newAchievements.map((key) => (
                <span key={key} className="nb-stamp habit-stamp-in mr-2 !text-reward-strong">{t.habit.achievements.items[key].name}</span>
              ))}
            </p>
          )}
          {notice.kind === 'break-over' && <PomodoroStartButton className="mt-2" onStarted={() => setNotice(null)} label={p.again} />}
        </div>
        <button type="button" onClick={() => setNotice(null)} aria-label={p.dismiss} className="-mr-1 h-7 w-7 shrink-0 rounded-full text-ink-500 hover:bg-surface-sunken hover:text-ink-900 flex items-center justify-center">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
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

// The dashboard's focus card: what a pomodoro is worth, the choice of length, the start button
// and how many were done today.
export function PomodoroCard({ pomodorosToday }: { pomodorosToday: number }) {
  const settings = usePomodoroSettings()
  const state = usePomodoroState()
  const { t, locale } = useI18n()
  const p = t.habit.pomodoro

  return (
    <div>
      <p className="text-caption text-ink-700">{format(p.intro, { xp: formatNumber(locale, POMODORO_BONUS_XP) })}</p>
      <div role="group" aria-label={p.title} className="mt-3 flex flex-wrap gap-2">
        {POMODORO_PRESETS.map((preset) => {
          const selected = preset.focusMinutes === settings.focusMinutes && preset.breakMinutes === settings.breakMinutes
          return (
            <button
              key={preset.focusMinutes}
              type="button"
              aria-pressed={selected}
              aria-label={format(p.presetLabel, { focus: preset.focusMinutes, pause: preset.breakMinutes })}
              onClick={() => savePomodoroSettings(preset)}
              className={cn('rounded-[8px] border px-2.5 py-1 text-caption font-semibold tabular-nums', selected ? 'border-accent bg-accent-soft text-ink-900' : 'border-border-default bg-surface-card text-ink-600 hover:border-accent')}
            >
              {format(p.preset, { focus: preset.focusMinutes, pause: preset.breakMinutes })}
            </button>
          )
        })}
      </div>
      <div className="mt-3">{state.phase === 'idle' ? <PomodoroStartButton /> : <PomodoroChip />}</div>
      <p className="mt-2 text-caption text-ink-600">{pomodorosToday > 0 ? plural(locale, pomodorosToday, p.today) : p.none}</p>
    </div>
  )
}
