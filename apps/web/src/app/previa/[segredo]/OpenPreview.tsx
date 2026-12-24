'use client'

import { useState, useTransition } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { openPreviewAction } from '@/app/actions/course.actions'
import { useI18n } from '@/i18n/client'

export function OpenPreview({ previewKey }: { previewKey: string }) {
  const text = useI18n().t.courses.preview
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  return (
    <div className="mt-6">
      <Button
        type="button"
        size="lg"
        className="w-full"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await openPreviewAction(previewKey)
            setError(result?.error ?? '')
          })
        }
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : text.open}
      </Button>
      {error && (
        <p role="alert" className="mt-3 text-caption font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
