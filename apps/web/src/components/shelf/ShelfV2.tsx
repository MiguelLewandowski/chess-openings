'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { listenForPageTurns } from '@/lib/page-turn-sound'
import { cn } from '@/lib/cn'
import { ShelfArrow } from './ShelfArrow'

// Prototype shelf of the library v2 (/openings?v=1..5). The same books, riffle and sound as
// LibraryShelf; the differences: every book stands on its own length of plank, so a line under
// the plank can carry its progress, and the row can wrap (the whole case in view) instead of
// scrolling sideways.

const REDUCE = '(prefers-reduced-motion: reduce)'

export function ShelfV2({
  label,
  heading,
  aside,
  layout = 'scroll',
  size = 'md',
  className,
  children,
}: {
  label: string
  heading?: ReactNode
  // Right of the heading: a link ("Ver a trilha").
  aside?: ReactNode
  layout?: 'scroll' | 'wrap'
  size?: 'sm' | 'md'
  className?: string
  children: ReactNode
}) {
  const rowRef = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: true })

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const measure = () => {
      const start = row.scrollLeft <= 1
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1
      row.toggleAttribute('data-more-before', !start)
      row.toggleAttribute('data-more-after', !end)
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }))
    }
    const ro = new ResizeObserver(measure)
    ro.observe(row)
    const pageTurns = listenForPageTurns(row)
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
      if (!li || lastPointer !== 'touch' || e.detail === 0 || li.hasAttribute('data-open')) return
      e.preventDefault()
      close()
      pageTurns.tapped(li)
      li.setAttribute('data-open', '')
      open = li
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

  const go = (direction: -1 | 1) => {
    const row = rowRef.current
    if (!row) return
    const book = row.querySelector<HTMLElement>('.shelf-book')?.offsetWidth ?? 0
    row.scrollBy({ left: direction * Math.max(book, row.clientWidth - book * 1.25), behavior: window.matchMedia(REDUCE).matches ? 'auto' : 'smooth' })
  }
  const overflows = layout === 'scroll' && !(edges.start && edges.end)

  return (
    <section aria-label={label} className={cn('v2-shelf', className)}>
      {(heading || aside || overflows) && (
        <div className="relative z-[4] flex min-h-11 items-end justify-between gap-3">
          <div className="min-w-0">
            {heading}
            {aside && <div className="mt-1 sm:hidden">{aside}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {aside && <div className="hidden sm:block">{aside}</div>}
            {overflows && (
              <>
                <ShelfArrow label="Livros anteriores" direction={-1} disabled={edges.start} onClick={() => go(-1)} />
                <ShelfArrow label="Próximos livros" direction={1} disabled={edges.end} onClick={() => go(1)} />
              </>
            )}
          </div>
        </div>
      )}
      <ul ref={rowRef} role="list" aria-label={label} className={cn('v2-row', layout === 'wrap' ? 'v2-wrap' : 'v2-scroll', size === 'sm' && 'v2-sm')}>
        {children}
      </ul>
    </section>
  )
}
