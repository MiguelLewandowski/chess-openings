'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { sounds } from '@/lib/sound'
import { useGameStore } from '@/store/GameStore'

// The small shelf beside the landing's lesson (?hero=c). A book opens under the pointer (CSS,
// as on the big shelf) with the sound of its leaves; on a phone the first tap opens it and the
// second follows its link. The book linked to `here` is the lesson already on the screen: its
// title page brings the visitor to it, from the start, instead of leaving the page.
export function HeroShelfRow({ label, here, children }: { label: string; here?: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const row = ref.current
    if (!row) return
    let touch = false
    const onPointerDown = (e: PointerEvent) => {
      touch = e.pointerType !== 'mouse'
    }
    const onEnter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') sounds.page()
    }
    const books = Array.from(row.querySelectorAll<HTMLElement>('.shelf-book'))
    for (const book of books) book.addEventListener('pointerenter', onEnter)

    const onClick = (e: MouseEvent) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('.shelf-book')
      if (!li) return
      if (touch && !li.hasAttribute('data-open')) {
        e.preventDefault()
        for (const open of row.querySelectorAll('.shelf-book[data-open]')) open.removeAttribute('data-open')
        li.setAttribute('data-open', '')
        sounds.page()
        return
      }
      if (here && li.querySelector('a.book')?.getAttribute('href') === here) {
        e.preventDefault()
        useGameStore.getState().restartExercise()
        const lesson = document.getElementById('hero-licao')
        lesson?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' })
        lesson?.querySelector<HTMLElement>('cg-board')?.focus?.()
      }
    }
    row.addEventListener('pointerdown', onPointerDown, true)
    row.addEventListener('click', onClick)
    return () => {
      for (const book of books) book.removeEventListener('pointerenter', onEnter)
      row.removeEventListener('pointerdown', onPointerDown, true)
      row.removeEventListener('click', onClick)
    }
  }, [here])

  return (
    <ul ref={ref} aria-label={label} className="hero-shelf-row">
      {children}
    </ul>
  )
}
