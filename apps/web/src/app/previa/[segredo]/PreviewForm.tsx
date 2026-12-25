'use client'

import { useActionState, type ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui'
import { openPreviewAction } from '@/app/actions/course.actions'

// Around the whole book: every lesson of the index is a button of this form (see BookContents).
// Nothing is opened by reading the page, so whatever fetches the link to draw its card enters nothing.
export function PreviewForm({ previewKey, children }: { previewKey: string; children: ReactNode }) {
  const [error, open] = useActionState(openPreviewAction.bind(null, previewKey), null)
  return (
    <form action={open} className="space-y-7 sm:space-y-8">
      {error && (
        <p role="alert" className="border-l-2 border-danger px-4 py-1 text-body text-danger">
          {error}
        </p>
      )}
      {children}
    </form>
  )
}

// Without a lesson, the course's page.
export function OpenButton({ lesson, children }: { lesson?: string; children: ReactNode }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" name="lesson" value={lesson ?? ''} size="name" disabled={pending} className="w-full sm:w-auto">
      {pending ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : children}
    </Button>
  )
}
