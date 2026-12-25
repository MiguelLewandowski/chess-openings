'use client'

import { useEffect, useRef, useState } from 'react'
import { ExternalLink, Play, X } from 'lucide-react'
import { parseMoveSource, videoMinute } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { lessonVideo } from '@/lib/lesson-video'
import { useCourseLanguage } from './CourseLanguage'

// "Ouça na aula, 4:06": where the teacher says what the move's sentence says. The video opens over
// the page's text, with the board in sight. Nothing is asked of another site before the tap.
// Render it with the move as its key: another move closes the video.
export function MoveSource({ source: stored }: { source: unknown }) {
  const { t } = useI18n()
  const m = t.play.source
  const courseLanguage = useCourseLanguage()
  const [open, setOpen] = useState(false)
  const line = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const opener = line.current
    close.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      // Still there when the video closed by itself, gone when the move changed.
      opener?.focus({ preventScroll: true })
    }
  }, [open])

  const source = parseMoveSource(stored)
  if (!source) return null

  const { player, page, site } = lessonVideo(source)
  const minute = videoMinute(source.start)
  const label = (
    <>
      <span className="ls-hear">
        <Play aria-hidden />
        {format(m.hear, { minute })}
        {!player && <span className="sr-only"> {m.newTab}</span>}
      </span>
      {source.quote && (
        <q className="ls-quote" lang={courseLanguage}>
          {source.quote}
        </q>
      )}
    </>
  )

  if (!player) {
    return (
      <a className="ls-source ls-enter" href={page} target="_blank" rel="noopener">
        {label}
      </a>
    )
  }
  return (
    <>
      <button ref={line} type="button" className="ls-source ls-enter" aria-expanded={open} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <div className="ls-video" role="group" aria-label={format(m.title, { minute })}>
          <iframe
            src={player}
            title={format(m.title, { minute })}
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            // YouTube refuses to play for a page that does not say where it is.
            referrerPolicy="strict-origin-when-cross-origin"
          />
          {source.quote && (
            <q className="ls-quote" lang={courseLanguage}>
              {source.quote}
            </q>
          )}
          <div className="ls-video-foot">
            <a href={page} target="_blank" rel="noopener">
              {format(m.openOn, { site: site ?? '' })}
              <ExternalLink aria-hidden />
              <span className="sr-only"> {m.newTab}</span>
            </a>
            <button ref={close} type="button" onClick={() => setOpen(false)}>
              <X aria-hidden />
              {m.close}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
