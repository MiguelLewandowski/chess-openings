'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { CourseOffer } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { saveCourseOffer, saveLessonVideos } from '@/app/actions/course.actions'
import { shrinkPhoto } from '@/lib/shrink-photo'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

export const fieldClass =
  'w-full rounded-[6px] border border-border-default bg-surface-app px-3 py-2 text-body text-ink-900 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent'
const labelClass = 'block text-caption font-semibold text-ink-900 mb-1.5'

type Message = { ok: boolean; text: string }

export function Feedback({ message }: { message: Message | null }) {
  if (!message) return null
  return (
    <p role={message.ok ? 'status' : 'alert'} className={`text-caption font-medium ${message.ok ? 'text-success-strong' : 'text-danger'}`}>
      {message.text}
    </p>
  )
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-caption text-ink-600">{hint}</p>}
    </div>
  )
}

// Who wrote the course and where it is sold.
export function OfferForm({ course, offer }: { course: string; offer: CourseOffer | null }) {
  const text = useI18n().t.courses.offer
  const router = useRouter()
  const [photo, setPhoto] = useState(offer?.author?.photo ?? '')
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, startTransition] = useTransition()

  const choose = async (file: File | undefined) => {
    if (!file) return
    try {
      setPhoto(await shrinkPhoto(file))
      setMessage(null)
    } catch {
      setMessage({ ok: false, text: text.photoFailed })
    }
  }

  return (
    <form
      className="mt-5 space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = (name: string) => String(data.get(name) ?? '').trim()
        startTransition(async () => {
          const result = await saveCourseOffer(course, {
            authorName: value('authorName'),
            authorPhoto: photo,
            authorBio: value('authorBio'),
            authorLinks: value('authorLinks').split(/\s+/).filter(Boolean),
            buyUrl: value('buyUrl'),
            priceText: value('priceText'),
          })
          setMessage(result)
          if (result.ok) router.refresh()
        })
      }}
    >
      <Field id="authorName" label={text.name}>
        <input id="authorName" name="authorName" defaultValue={offer?.author?.name} maxLength={80} className={fieldClass} />
      </Field>
      <div>
        <p id="photo-label" className={labelClass}>
          {text.photo}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element -- a data: address: there is nothing to optimize
            <img src={photo} alt="" width={64} height={64} className="h-16 w-16 rounded-[2px] border border-border-default object-cover" />
          )}
          <input
            type="file"
            accept="image/*"
            aria-labelledby="photo-label"
            onChange={(event) => void choose(event.target.files?.[0])}
            className="max-w-full text-caption text-ink-700"
          />
          {photo && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setPhoto('')}>
              {text.removePhoto}
            </Button>
          )}
        </div>
      </div>
      <Field id="authorBio" label={text.bio}>
        <textarea id="authorBio" name="authorBio" defaultValue={offer?.author?.bio ?? ''} maxLength={400} rows={3} className={fieldClass} />
      </Field>
      <Field id="authorLinks" label={text.links} hint={text.linksHint}>
        <textarea id="authorLinks" name="authorLinks" defaultValue={offer?.author?.links.join('\n')} rows={2} className={fieldClass} />
      </Field>
      <Field id="buyUrl" label={text.buyUrl} hint={text.buyUrlHint}>
        <input id="buyUrl" name="buyUrl" type="url" pattern="https://.+" defaultValue={offer?.buyUrl ?? ''} maxLength={500} className={fieldClass} />
      </Field>
      <Field id="priceText" label={text.price} hint={text.priceHint}>
        <input id="priceText" name="priceText" defaultValue={offer?.priceText ?? ''} maxLength={40} className={fieldClass} />
      </Field>
      <Button type="submit" disabled={pending}>
        {text.save}
      </Button>
      <Feedback message={message} />
    </form>
  )
}

export interface LessonVideo {
  id: string
  title: string
  videoUrl: string | null
}

// The author's video of each lesson. Only the changed ones are sent.
export function VideosForm({ lessons }: { lessons: readonly LessonVideo[] }) {
  const text = useI18n().t.courses.offer
  const router = useRouter()
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      className="mt-5 space-y-5"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const changed = lessons
          .map(({ id, videoUrl }) => ({ id, before: videoUrl ?? '', videoUrl: String(data.get(id) ?? '').trim() }))
          .filter((video) => video.videoUrl !== video.before)
          .map(({ id, videoUrl }) => ({ id, videoUrl }))
        startTransition(async () => {
          setMessage(await saveLessonVideos(changed))
          router.refresh()
        })
      }}
    >
      {lessons.map((lesson) => (
        <Field key={lesson.id} id={lesson.id} label={lesson.title}>
          <input
            id={lesson.id}
            name={lesson.id}
            type="url"
            pattern="https://.+"
            aria-label={format(text.videoOf, { lesson: lesson.title })}
            defaultValue={lesson.videoUrl ?? ''}
            maxLength={500}
            className={fieldClass}
          />
        </Field>
      ))}
      <Button type="submit" disabled={pending}>
        {text.save}
      </Button>
      <Feedback message={message} />
    </form>
  )
}
