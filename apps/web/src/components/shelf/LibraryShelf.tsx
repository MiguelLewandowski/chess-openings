'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { listenForPageTurns } from '@/lib/page-turn-sound'

// One compartment of the library's case: the books of one subject, each on its own length of
// plank with its name under it. The row wraps instead of scrolling, so the whole case is in view.
// The books arrive rendered on the server; this only adds the riffle's sound and, on touch
// screens, the cover that opens under the finger while the course's page arrives.
export function LibraryShelf({ label, children }: { label: string; children: ReactNode }) {
  const rowRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const pageTurns = listenForPageTurns(row)
    let lastPointer = ''
    const onPointerDown = (e: PointerEvent) => {
      lastPointer = e.pointerType
    }
    // A keyboard "click" (Enter) has no detail; there the focus has already opened the book.
    const onClick = (e: MouseEvent) => {
      const li = (e.target as Element).closest<HTMLElement>('.shelf-book')
      if (!li || lastPointer !== 'touch' || e.detail === 0) return
      pageTurns.tapped(li)
      li.setAttribute('data-open', '')
    }
    row.addEventListener('pointerdown', onPointerDown)
    row.addEventListener('click', onClick, true)
    return () => {
      pageTurns.stop()
      row.removeEventListener('pointerdown', onPointerDown)
      row.removeEventListener('click', onClick, true)
    }
  }, [])

  return (
    <ul ref={rowRef} role="list" aria-label={label} className="case-row">
      {children}
    </ul>
  )
}
