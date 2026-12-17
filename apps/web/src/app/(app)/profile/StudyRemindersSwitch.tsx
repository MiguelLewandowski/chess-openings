'use client'

import { useState, useTransition } from 'react'
import { setStudyRemindersAction } from '@/app/actions/reminders.actions'
import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'

// On/off for the evening review e-mail. Flips at once and goes back if the save fails.
export function StudyRemindersSwitch({ initial }: { initial: boolean }) {
  const { t: messages } = useI18n()
  const t = messages.reminders.profile
  const [enabled, setEnabled] = useState(initial)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const toggle = () => {
    const next = !enabled
    setEnabled(next)
    setFailed(false)
    startTransition(async () => {
      const saved = await setStudyRemindersAction(next).catch(() => null)
      if (saved) setEnabled(saved.enabled)
      else {
        setEnabled(!next)
        setFailed(true)
      }
    })
  }

  return (
    <div className="flex items-center gap-2 shrink-0">
      {failed && (
        <span role="alert" className="text-caption text-danger">
          {t.failed}
        </span>
      )}
      <span className="text-caption text-ink-600" aria-hidden>
        {enabled ? t.on : t.off}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={t.label}
        disabled={pending}
        onClick={toggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60',
          enabled ? 'bg-accent' : 'bg-surface-sunken border border-border-default',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-surface-card shadow-sm transition-transform',
            enabled ? 'translate-x-[22px]' : 'translate-x-[2px]',
          )}
        />
      </button>
    </div>
  )
}
