'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Coffee, Timer, X } from 'lucide-react'
import type { PomodoroOutcome } from '@chess-openings/domain'
import { finishPomodoroAction } from '@/app/actions/progress.actions'
import { useI18n } from '@/i18n/client'
import { format, formatNumber } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { advancePomodoro, type FinishedFocus } from '@/lib/pomodoro'
import { readPomodoroState, savePomodoroState, usePomodoroState } from '@/lib/pomodoro-store'
import { sounds } from '@/lib/sound'
import { PomodoroStartButton } from './Pomodoro'

type Notice = { kind: 'focus-done'; outcome: PomodoroOutcome | null; breakMinutes: number } | { kind: 'break-over' }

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
            notify(format(texts.done, { minutes: breakMinutes }))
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
      : format(p.done, { minutes: formatNumber(locale, notice.breakMinutes) })

  return (
    <div role="status" aria-live="polite" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rise-in">
      <div className={cn('flex items-start gap-3 rounded-[12px] border px-4 py-3 shadow-lg', notice.kind === 'focus-done' && notice.outcome?.counted ? 'border-reward/50 bg-reward-subtle' : 'border-border-default bg-surface-card')}>
        {notice.kind === 'break-over' ? <Timer className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden /> : <Coffee className="mt-0.5 h-5 w-5 shrink-0 text-reward-strong" aria-hidden />}
        <div className="min-w-0 flex-1">
          <p className="text-caption font-semibold text-ink-900">{text}</p>
          {notice.kind === 'break-over' && <PomodoroStartButton className="mt-2" onStarted={() => setNotice(null)} label={p.again} />}
        </div>
        <button type="button" onClick={() => setNotice(null)} aria-label={p.dismiss} className="-mr-1 h-7 w-7 shrink-0 rounded-full text-ink-500 hover:bg-surface-sunken hover:text-ink-900 flex items-center justify-center">
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}
