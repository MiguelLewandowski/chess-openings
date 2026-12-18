'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { listenForPageTurns } from '@/lib/page-turn-sound'

// One compartment of the library's case: the books of one subject, each on its own length of
// plank, so the line under it can carry the book's progress. The row wraps instead of scrolling,
// so the whole case is in view. The books arrive rendered on the server; this only adds the
// riffle's sound and the first-tap-opens on touch screens, the same gesture as the landing's.
export function LibraryShelf({ label, children }: { label: string; children: ReactNode }) {
  const rowRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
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
    // A tap on a touch screen: the first one opens the book, the second goes in. A keyboard
    // "click" (Enter) has no detail: it goes straight in.
    const onClick = (e: MouseEvent) => {
      const li = (e.target as Element).closest<HTMLElement>('.shelf-book')
      if (!li || lastPointer !== 'touch' || e.detail === 0 || li.hasAttribute('data-open')) return
      e.preventDefault()
      close()
      pageTurns.tapped(li)
      li.setAttribute('data-open', '')
      open = li
    }
    const onDocumentPointerDown = (e: PointerEvent) => {
      if (open && !open.contains(e.target as Node)) close()
    }
    row.addEventListener('pointerdown', onPointerDown)
    row.addEventListener('click', onClick, true)
    document.addEventListener('pointerdown', onDocumentPointerDown)
    return () => {
      pageTurns.stop()
      row.removeEventListener('pointerdown', onPointerDown)
      row.removeEventListener('click', onClick, true)
      document.removeEventListener('pointerdown', onDocumentPointerDown)
    }
  }, [])

  return (
    <ul ref={rowRef} role="list" aria-label={label} className="case-row">
      {children}
    </ul>
  )
}
