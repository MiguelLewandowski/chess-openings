'use client'

import { useRef, useState, useTransition } from 'react'
import { usePathname } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { MAX_PREVIEW_NOTE } from '@chess-openings/domain'
import { sendPreviewNote } from '@/app/actions/course.actions'
import { useCourseLanguage } from '@/components/chess/CourseLanguage'
import { Button } from '@/components/ui'
import { format } from '@/i18n/format'
import { useI18n } from '@/i18n/client'
import { moveLabel } from '@/lib/coach-message'
import { reportMistakeMail } from '@/lib/report-mistake'
import { useGameStore } from '@/store/GameStore'

/** In a draft: the author writes how they would say it, and the house gets the lesson and the move. */
export function PreviewNote({ course, lessonId, lesson }: { course: string; lessonId: string; lesson: string }) {
  const { t } = useI18n()
  const text = t.legal.previewNote
  const courseLanguage = useCourseLanguage()
  const page = usePathname()
  const current = useGameStore((s) => s.exerciseMoves.find((move) => move.id === s.currentNodeId))
  const move = current ? moveLabel(current.san, current.fen, courseLanguage) : null
  const dialog = useRef<HTMLDialogElement>(null)
  const [note, setNote] = useState('')
  const [state, setState] = useState<'writing' | 'sent' | 'failed'>('writing')
  const [pending, startTransition] = useTransition()

  const open = () => {
    if (state === 'sent') setState('writing')
    dialog.current?.showModal()
  }
  const send = () =>
    startTransition(async () => {
      const sent = await sendPreviewNote({ lessonId, move, fen: current?.fen ?? null, text: note }).catch(() => false)
      if (sent) setNote('')
      setState(sent ? 'sent' : 'failed')
    })

  return (
    <>
      <button type="button" onClick={open} className="cursor-pointer font-semibold text-accent underline underline-offset-4 hover:text-accent-hover focus-visible:shadow-focus focus-visible:outline-none">
        {text.open}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="preview-note-title"
        // The lesson listens to the whole window: Enter, the space bar and the arrows stay here.
        onKeyDown={(event) => event.stopPropagation()}
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="nb-plain m-auto w-[min(460px,calc(100vw-24px))] max-w-none p-0 text-body text-ink-900 backdrop:bg-scrim"
      >
        <div className="flex flex-col gap-4 p-5">
          <div>
            <h2 id="preview-note-title" className="font-display text-title font-medium leading-tight">
              {state === 'sent' ? text.sent : text.title}
            </h2>
            {state !== 'sent' && <p className="mt-1.5 leading-snug text-ink-700">{move ? format(text.at, { lesson, move }) : lesson}</p>}
          </div>
          {state === 'sent' ? (
            <Button onClick={() => dialog.current?.close()}>{text.back}</Button>
          ) : (
            <form action={send} className="flex flex-col gap-4">
              <textarea
                aria-labelledby="preview-note-title"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                required
                maxLength={MAX_PREVIEW_NOTE}
                rows={5}
                className="w-full resize-y rounded-[3px] border border-border-strong bg-paper px-3 py-2 text-body leading-snug text-ink-900 focus:outline-none focus-visible:shadow-focus"
              />
              {state === 'failed' && (
                <p role="alert" className="text-danger">
                  {text.failed}{' '}
                  <a href={reportMistakeMail({ course, lesson, move, page, wrong: note }, t.legal.mistake)} className="font-semibold underline underline-offset-4">
                    {text.byMail}
                  </a>
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>
                  {text.cancel}
                </Button>
                <Button type="submit" disabled={pending || !note.trim()}>
                  {pending ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : text.send}
                </Button>
              </div>
            </form>
          )}
        </div>
      </dialog>
    </>
  )
}
