'use client'

import { useId, useState, useTransition } from 'react'
import { saveAssistantSettings } from '@/app/actions/course.actions'
import { Button } from '@/components/ui'
import { useI18n } from '@/i18n/client'

// Turns the course's assistant on and off and sets what it may spend in a month.
export function AssistantSwitch({ course, enabled, ceilingCents }: { course: string; enabled: boolean; ceilingCents: number }) {
  const text = useI18n().t.courses.assistant
  const [dollars, setDollars] = useState(String(ceilingCents / 100))
  const [message, setMessage] = useState('')
  const [saving, start] = useTransition()
  const field = useId()

  const save = (settings: { enabled: boolean; ceilingCents: number }) =>
    start(async () => {
      const result = await saveAssistantSettings(course, settings)
      setMessage(result.text)
    })

  return (
    <>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault()
          save({ enabled, ceilingCents: Math.round(Number(dollars) * 100) })
        }}
      >
        <Button type="button" variant={enabled ? 'secondary' : 'primary'} disabled={saving} onClick={() => save({ enabled: !enabled, ceilingCents })}>
          {enabled ? text.turnOff : text.turnOn}
        </Button>
        <div>
          <label htmlFor={field} className="block text-body text-ink-700">
            {text.ceiling}
          </label>
          <input
            id={field}
            type="number"
            inputMode="decimal"
            min={0}
            max={100}
            step={0.5}
            required
            value={dollars}
            onChange={(event) => setDollars(event.target.value)}
            className="mt-1 h-11 w-32 rounded-[6px] border border-border-strong bg-transparent px-3 text-body text-ink-900"
          />
        </div>
        <Button type="submit" variant="secondary" disabled={saving}>
          {text.save}
        </Button>
      </form>
      <p role="status" className="mt-2 min-h-6 text-body text-ink-700">
        {message}
      </p>
    </>
  )
}
