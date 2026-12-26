'use client'

import Link from 'next/link'
import { useContext, useEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, History } from 'lucide-react'
import { SoundToggle } from '@/components/habit/SoundToggle'
import { useI18n } from '@/i18n/client'
import { isTypingTarget } from '@/lib/lesson-reader'
import { LookBackContext } from './LookBackContext'

// What heads the page: the lesson's name and the way out. The landing's lesson leads nowhere.
export interface LessonPlace {
  title: string
  back?: { href: string; label: string }
  // What kind of lesson it is (a trap), said where it opens.
  stamp?: string | null
}

// One page of the lesson: the name, what is said (the only part that may scroll) and one row of
// actions. The buttons carry the keys: `data-onward` answers →, `data-back` ←, `data-hint` "?"
// and `data-go`, the green one, Enter and the space bar.
export function LessonSheet({
  place,
  from,
  foot,
  children,
  hushed = false,
  page,
  onType,
  onNothing,
}: {
  place: LessonPlace
  // Before the lesson begins its name is the page's subject, and the header says where one came from.
  from?: string
  foot: ReactNode
  children: ReactNode
  // While a piece moves the page is silent.
  hushed?: boolean
  // What the page is about: a new one is read from its top.
  page: string | null
  // On the student's turn: a letter or "/" starts writing the move.
  onType?: (first: string) => void
  // → or Enter while the page has nothing to press: the answer is the student's.
  onNothing?: () => void
}) {
  const body = useRef<HTMLDivElement>(null)
  const Name = place.back ? 'h1' : 'h2'
  const { t } = useI18n()
  const lookBack = useContext(LookBackContext)?.({ place, page })

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [page])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement
      if (isTypingTarget(target)) return
      const own = body.current?.parentElement
      const sheet = own?.closest<HTMLElement>('.ls-sheet')
      // Under the look at an earlier move the page waits, keys included.
      if (!sheet || own?.closest('[inert]')) return
      const press = (selector: string) => {
        const button = own?.querySelector<HTMLElement>(`${selector}:not(:disabled)`)
        if (!button) return selector !== '[data-back]' && selector !== '[data-hint]' && onNothing?.()
        event.preventDefault()
        button.click()
        // From the first key on, the focus lives in the page.
        if (document.activeElement === document.body) sheet.focus({ preventScroll: true })
      }
      if (event.key === 'ArrowRight') return press('[data-onward]')
      if (event.key === 'ArrowLeft') return press('[data-back]')
      // On the landing the other keys belong to the page, unless the student is in the lesson.
      if (sheet.closest('[data-embedded]') && !sheet.contains(target)) return
      if (event.key === 'Enter' || event.key === ' ') {
        if (!target.closest('button, a, summary, [role=button], [role=slider]')) press('[data-go]')
      } else if (event.key === '?') press('[data-hint]')
      else if (onType && !event.repeat && /^[/a-hA-Z0]$/.test(event.key)) {
        event.preventDefault()
        onType(event.key === '/' ? '' : event.key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onType, onNothing])

  return (
    <>
      <header className="ls-head">
        {place.back && from ? (
          <Link href={place.back.href} aria-label={place.back.label} className="ls-from">
            <ChevronLeft aria-hidden />
            <span className="ls-name">{from}</span>
          </Link>
        ) : place.back ? (
          <Link href={place.back.href} aria-label={place.back.label}>
            <ChevronLeft aria-hidden />
          </Link>
        ) : (
          <span className="w-3" />
        )}
        {!from && <Name className="ls-name">{place.title}</Name>}
        {from && place.stamp && <span className="nb-stamp ml-2 shrink-0">{place.stamp}</span>}
        {lookBack && (
          <button type="button" className="ls-rever" data-back onClick={lookBack}>
            <History aria-hidden />
            {t.play.lookBack.open}
          </button>
        )}
        <SoundToggle />
      </header>
      <div ref={body} className="ls-body" data-lesson-text data-hush={hushed || undefined}>
        {children}
      </div>
      <div className="ls-foot" data-lesson-actions>
        {foot}
      </div>
    </>
  )
}
