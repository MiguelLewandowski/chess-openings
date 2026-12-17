'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { listenForPageTurns } from '@/lib/page-turn-sound'
import { ShelfArrow } from './ShelfArrow'

// One shelf of the library: a heading, a row of books on a plank and, only when the row is wider
// than the screen, two arrows. Unlike the landing's carousel it never moves by itself: this is a
// screen to choose, not a shop window. The row is a native horizontal scroller (a swipe, a
// trackpad or Shift + wheel move it; Tab brings a book into view), so there are no clones and no
// animation loop. The books arrive rendered on the server; this only adds the arrows and the
// first-tap-opens on touch screens, the same gesture as the landing's.

const REDUCE = '(prefers-reduced-motion: reduce)'

export function LibraryShelf({
  id,
  heading,
  label,
  previous,
  next,
  children,
}: {
  id: string
  heading: ReactNode
  // The list's accessible name: "Continuar lendo".
  label: string
  previous: string
  next: string
  children: ReactNode
}) {
  const rowRef = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  useEffect(() => {
    const row = rowRef.current
    if (!row) return

    // Which ends of the row are hidden; also read by the CSS (fade on the cut side).
    const measure = () => {
      const start = row.scrollLeft <= 1
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
      row.toggleAttribute('data-more-before', !start)
      row.toggleAttribute('data-more-after', !end)
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }))
    }
    const ro = new ResizeObserver(measure)
    ro.observe(row)

    // ── A tap on a touch screen: the first one opens the book, the second goes in. ──
    // A book opening turns a page. The row never moves by itself here.
    const pageTurns = listenForPageTurns(row, { place: 'library' })
    let lastPointer = ''
    let open: HTMLElement | null = null
    const close = () => {
      open?.removeAttribute('data-open')
      open = null
    }
    const onPointerDown = (e: PointerEvent) => {
      lastPointer = e.pointerType
    }
    const onClick = (e: MouseEvent) => {
      const li = (e.target as Element).closest<HTMLElement>('.shelf-book')
      // A keyboard "click" (Enter) has no detail: it goes straight in.
      if (!li || lastPointer !== 'touch' || e.detail === 0 || li.hasAttribute('data-open')) return
      e.preventDefault()
      close()
      li.setAttribute('data-open', '')
      open = li
      pageTurns.tapped()
      // The cover swings out to the left: make room for it when the book is near an edge.
      const box = li.getBoundingClientRect()
      const frame = row.getBoundingClientRect()
      if (box.left < frame.left + box.width * 0.7 || box.right > frame.right) {
        li.scrollIntoView({ inline: 'center', block: 'nearest', behavior: window.matchMedia(REDUCE).matches ? 'auto' : 'smooth' })
      }
    }
    const onDocumentPointerDown = (e: PointerEvent) => {
      if (open && !open.contains(e.target as Node)) close()
    }

    row.addEventListener('scroll', measure, { passive: true })
    row.addEventListener('pointerdown', onPointerDown)
    row.addEventListener('click', onClick, true)
    document.addEventListener('pointerdown', onDocumentPointerDown)
    return () => {
      ro.disconnect()
      pageTurns.stop()
      row.removeEventListener('scroll', measure)
      row.removeEventListener('pointerdown', onPointerDown)
      row.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerdown', onDocumentPointerDown)
    }
  }, [])

  // About a screenful at a time, keeping the last book in sight.
  const go = (direction: -1 | 1) => {
    const row = rowRef.current
    if (!row) return
    const book = row.querySelector<HTMLElement>('.shelf-book')?.offsetWidth ?? 0
    row.scrollBy({
      left: direction * Math.max(book, row.clientWidth - book * 1.25),
      behavior: window.matchMedia(REDUCE).matches ? 'auto' : 'smooth',
    })
  }
  const overflows = !(edges.start && edges.end)

  return (
    <section aria-labelledby={id} className="library-shelf">
      <div className="relative z-[4] flex min-h-11 items-end justify-between gap-3">
        <div id={id} className="min-w-0">
          {heading}
        </div>
        {overflows && (
          <div className="flex shrink-0 gap-2">
            <ShelfArrow label={previous} direction={-1} disabled={edges.start} onClick={() => go(-1)} />
            <ShelfArrow label={next} direction={1} disabled={edges.end} onClick={() => go(1)} />
          </div>
        )}
      </div>
      <div className="library-bay">
        <span aria-hidden className="library-wall" />
        <ul ref={rowRef} role="list" aria-label={label} className="library-row">
          {children}
        </ul>
        <div aria-hidden className="plank relative z-[3] h-[18px] sm:h-[22px]" />
      </div>
    </section>
  )
}
