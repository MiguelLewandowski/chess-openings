'use client'

import Link from 'next/link'
import { useContext, useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react'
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

// How far the finger goes before the drawer follows it.
const PULL_PX = 24
// A line's descenders past the edge are not text left out.
const SPILL_PX = 6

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
  lifted,
  onLift,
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
  // On a phone the page is a drawer under the board: at rest it says what to play, pulled up it shows
  // the rest. Given by who has more to show; the others only pull when their text does not fit.
  lifted?: boolean
  onLift?: (lifted: boolean) => void
}) {
  const body = useRef<HTMLDivElement>(null)
  const Name = place.back ? 'h1' : 'h2'
  const { t } = useI18n()
  const lookBack = useContext(LookBackContext)?.({ place, page })

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [page, lifted])

  const [openPage, setOpenPage] = useState<string | null | undefined>(undefined)
  const [spills, setSpills] = useState(false)
  const up = lifted ?? openPage === page
  const lift = onLift ?? ((open: boolean) => setOpenPage(open ? page : undefined))
  const pulls = !!onLift || up || spills
  useEffect(() => {
    const text = body.current
    if (!text) return
    const observer = new ResizeObserver(() => setSpills(text.scrollHeight > text.clientHeight + SPILL_PX))
    for (const each of [text, ...text.children]) observer.observe(each)
    return () => observer.disconnect()
  }, [children])

  const grip = useRef<HTMLDivElement>(null)
  const pull = useRef<number | null>(null)
  const onTouchStart = (event: TouchEvent) => {
    // Beside the board there is no drawer, and its handle is not drawn.
    if (!grip.current?.offsetParent) return
    // A text read halfway scrolls back first; only from its top does the pull close the drawer.
    const reading = body.current?.contains(event.target as Node) && body.current.scrollTop > 0
    pull.current = reading || event.touches.length > 1 ? null : event.touches[0].clientY
  }
  const onTouchMove = (event: TouchEvent) => {
    if (pull.current === null) return
    const moved = event.touches[0].clientY - pull.current
    if (up ? moved < PULL_PX : moved > -PULL_PX) return
    pull.current = null
    lift(!up)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      const target = event.target as HTMLElement
      if (isTypingTarget(target)) return
      const own = body.current?.closest('.ls-paper')?.parentElement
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
      {up && <div className="ls-veil" aria-hidden onClick={() => lift(false)} />}
      <div className="ls-paper" data-lifted={up || undefined} data-pulls={pulls || undefined} data-spills={(spills && !up) || undefined} onTouchStart={onTouchStart} onTouchMove={onTouchMove}>
        {pulls && <div ref={grip} className="ls-pull" aria-hidden onClick={() => lift(!up)} />}
        <div ref={body} className="ls-body" data-lesson-text data-hush={hushed || undefined}>
          {children}
        </div>
        <div className="ls-foot" data-lesson-actions>
          {foot}
        </div>
      </div>
    </>
  )
}
