'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { CourseStatus, MissingToSell } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { renewPreviewLink, setCourseStatus } from '@/app/actions/course.actions'
import { useI18n } from '@/i18n/client'

type Message = { ok: boolean; text: string }

interface CourseStateProps {
  course: string
  status: CourseStatus
  previewKey: string | null
  // What the course lacks to be sold, said before it is published.
  missing: MissingToSell[]
}

export function CourseState({ course, status, previewKey, missing }: CourseStateProps) {
  const text = useI18n().t.courses.admin
  const router = useRouter()
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, startTransition] = useTransition()
  const draft = status === 'DRAFT'

  const run = (change: () => Promise<Message>) =>
    startTransition(async () => {
      const result = await change()
      // The answer shows together with the refreshed page: "changed" must not sit over the old link.
      startTransition(() => {
        setMessage(result)
        router.refresh()
      })
    })

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/previa/${previewKey}`)
      setMessage({ ok: true, text: text.copied })
    } catch {
      setMessage({ ok: false, text: text.failed })
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <div>
        <h3 className="text-caption font-semibold text-ink-900">{text.stateTitle}</h3>
        <p className="mt-1 text-caption text-ink-700">{draft ? text.draftNote : text.publishedNote}</p>
        {draft && missing.length > 0 && (
          <div className="mt-4">
            <h3 className="text-caption font-semibold text-ink-900">{text.missingTitle}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-body leading-snug text-ink-700">
              {missing.map((field) => (
                <li key={field}>{text.missing[field]}</li>
              ))}
            </ul>
            <p className="mt-2 text-body leading-snug text-ink-700">{text.missingWhere}</p>
          </div>
        )}
        <Button
          type="button"
          variant={draft ? 'primary' : 'secondary'}
          className="mt-3"
          disabled={pending}
          onClick={() => run(() => setCourseStatus(course, draft ? 'PUBLISHED' : 'DRAFT'))}
        >
          {!draft ? text.unpublish : missing.length > 0 ? text.publishAnyway : text.publish}
        </Button>
        <p className="mt-2 text-caption text-ink-600">{draft ? text.publishNote : text.unpublishNote}</p>
      </div>

      {draft && previewKey && (
        <div>
          <h3 className="text-caption font-semibold text-ink-900">{text.linkTitle}</h3>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button type="button" variant="secondary" disabled={pending} onClick={copy}>
              {text.copy}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => run(() => renewPreviewLink(course))}>
              {text.renew}
            </Button>
          </div>
          <p className="mt-2 text-caption text-ink-600">{text.renewNote}</p>
        </div>
      )}

      {message && (
        <p role={message.ok ? 'status' : 'alert'} className={`text-caption font-medium ${message.ok ? 'text-success-strong' : 'text-danger'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
