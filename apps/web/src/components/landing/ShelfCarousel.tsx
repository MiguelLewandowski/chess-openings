'use client'

import { useCallback, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { pageTarget, shelfScroll } from '@/lib/shelf-carousel'

// The row of books stays a native scroller (snap, swipe, keyboard focus scrolls it). This only
// adds the arrows and the faded edges, and only when the books do not fit. The books themselves
// are rendered on the server and arrive as children.

// What the server (and the first paint) assumes: everything fits, so no arrows.
const FITS = '0|1|1'

export function ShelfCarousel({
  label,
  previous,
  next,
  children,
}: {
  label: string
  previous: string
  next: string
  children: ReactNode
}) {
  const track = useRef<HTMLUListElement>(null)

  const subscribe = useCallback((onChange: () => void) => {
    const el = track.current
    if (!el) return () => {}
    el.addEventListener('scroll', onChange, { passive: true })
    // The row resizes with the window; the books resize when the fonts arrive.
    const observer = new ResizeObserver(onChange)
    observer.observe(el)
    for (const child of Array.from(el.children)) observer.observe(child)
    return () => {
      el.removeEventListener('scroll', onChange)
      observer.disconnect()
    }
  }, [])

  // A string snapshot, so an unchanged state compares equal and does not re-render.
  const snapshot = useSyncExternalStore(
    subscribe,
    () => {
      const el = track.current
      if (!el) return FITS
      const s = shelfScroll(el)
      return [s.overflows, s.atStart, s.atEnd].map(Number).join('|')
    },
    () => FITS,
  )
  const [overflows, atStart, atEnd] = snapshot.split('|').map((flag) => flag === '1')

  const go = (direction: -1 | 1) => {
    const el = track.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: pageTarget(el, direction), behavior: reduce ? 'auto' : 'smooth' })
  }

  const fade = overflows ? [atStart ? '' : 'start', atEnd ? '' : 'end'].filter(Boolean).join(' ') : ''

  return (
    <>
      {/* The arrows sit in the space the shelf always had above it, so nothing moves when they appear. */}
      <div className="relative z-[4] flex h-11 items-center justify-end gap-2 px-4">
        {overflows && (
          <>
            <ArrowButton label={previous} direction={-1} disabled={atStart} onClick={() => go(-1)} />
            <ArrowButton label={next} direction={1} disabled={atEnd} onClick={() => go(1)} />
          </>
        )}
      </div>
      <ul
        ref={track}
        aria-label={label}
        data-fade={fade || undefined}
        className={cn(
          'shelf-track relative z-[2] flex items-end gap-3 sm:gap-4 overflow-x-auto overscroll-x-contain',
          'snap-x snap-mandatory scroll-px-4 px-4 pt-6 sm:pt-8 md:justify-center-safe [scrollbar-width:none]',
        )}
      >
        {children}
      </ul>
    </>
  )
}

function ArrowButton({ label, direction, disabled, onClick }: { label: string; direction: -1 | 1; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-11 w-11 items-center justify-center rounded-full border border-(--wall-rule) bg-(--wall) text-ink-900',
        'shadow-[0_2px_8px_-4px_rgba(40,22,8,.35)] cursor-pointer transition-opacity duration-150',
        'disabled:cursor-default disabled:opacity-35',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--gold)',
      )}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={direction < 0 ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} />
      </svg>
    </button>
  )
}
