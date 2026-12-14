'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/cn'
import {
  approachSpeed,
  centeredOffset,
  clonesPerSide,
  cruiseSpeed,
  nearestBook,
  shouldCruise,
  wrapShift,
  type ShelfGeometry,
} from '@/lib/shelf-carousel'

// The shelf as an endless row, like a baggage carousel. The books arrive rendered on the server
// (the real list); here, copies of that list are cloned from the DOM on each side, and the row
// moves with a transform. When the middle of the screen passes a whole lap, the row steps back by
// exactly that lap: the copy now in its place is identical, so nothing jumps. Only the real list
// is reachable by the keyboard and screen readers.
//
// The row cruises at about 20px a second and eases to a stop whenever the visitor reaches for it
// (pointer over the shelf, focus, a touch, an open book), resuming 1.5 s later. The cruise is a
// Web Animation (compositor); arrows, swipes and the keyboard glide with requestAnimationFrame. It never cruises
// with reduced motion, in a background tab or off screen, and a button pauses it for good.

const REDUCE = '(prefers-reduced-motion: reduce)'
const REST_MS = 1500
const DRAG_THRESHOLD = 6

const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4)

function subscribeReduced(onChange: () => void) {
  const query = window.matchMedia(REDUCE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

interface Glide {
  from: number
  to: number
  start: number
  duration: number
  index: number
  done?: () => void
}

interface Engine {
  go: (direction: -1 | 1) => void
  wake: () => void
}

export function ShelfCarousel({
  label,
  carousel,
  previous,
  next,
  pause,
  resume,
  children,
}: {
  label: string
  carousel: string
  previous: string
  next: string
  pause: string
  resume: string
  children: ReactNode
}) {
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const realRef = useRef<HTMLUListElement>(null)
  const beforeRef = useRef<HTMLDivElement>(null)
  const afterRef = useRef<HTMLDivElement>(null)
  const engine = useRef<Engine | null>(null)
  const pausedRef = useRef(false)
  const router = useRouter()
  const [paused, setPaused] = useState(false)
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCE).matches, () => false)

  useEffect(() => {
    const vp = viewportRef.current
    const track = trackRef.current
    const real = realRef.current
    const before = beforeRef.current
    const after = afterRef.current
    if (!vp || !track || !real || !before || !after) return
    const reduceQuery = window.matchMedia(REDUCE)

    let geo: ShelfGeometry = { viewport: 0, book: 0, step: 0 }
    let count = 0
    let lap = 0
    let gap = 0
    let side = -1
    let realStart = 0
    let x = 0
    let built = false

    // The cruise runs as a Web Animation of the track's transform, so the compositor moves it
    // and the main thread is free between frames; `rate` (0..1) eases it in and out.
    let cruise: Animation | null = null
    let cruiseFrom = 0
    let cruiseMs = 0
    let rate = 0
    let raf = 0
    let lastFrame = 0
    let glide: Glide | null = null
    let restUntil = 0
    let restTimer = 0

    let hovering = false
    let focused = false
    let touching = false
    let touchTimer = 0
    let dragging = false
    let hidden = document.hidden
    let offscreen = false
    let openBook: HTMLElement | null = null

    // The track's box is the real list alone, centered by CSS (left: 50%); the copies hang off
    // its sides. Only this transform moves, so the layout never shifts.
    const render = () => {
      track.style.transform = `translate3d(${realStart - x - geo.viewport / 2}px,0,0)`
    }

    // Keeps the middle of the screen over the real list; returns how far the row moved.
    const normalize = () => {
      const d = lap > 0 ? wrapShift(x + geo.viewport / 2, { start: realStart, length: lap }) : 0
      x += d
      return d
    }

    const transformAt = (offset: number) => `translate3d(${realStart - offset - geo.viewport / 2}px,0,0)`

    // Where the cruising row is now, read from the animation's clock (no layout read).
    const cruiseOffset = () => {
      const time = Number(cruise?.currentTime ?? 0)
      return cruiseFrom + ((time % cruiseMs) / cruiseMs) * lap
    }

    const stopCruise = () => {
      if (!cruise) return
      x = cruiseOffset()
      normalize()
      cruise.cancel()
      cruise = null
      rate = 0
      render()
    }

    // One lap at cruise speed, looping. The row starts where it is, runs until the middle of the
    // screen reaches the end of the real list, steps back one lap (the identical copy takes its
    // place) and runs on to where it started: an endless loop with no frame of ours in it.
    const startCruise = () => {
      normalize()
      cruiseFrom = x
      cruiseMs = (lap / cruiseSpeed(geo.viewport)) * 1000
      const lowest = realStart - geo.viewport / 2
      const split = (lowest + lap - x) / lap
      const frames: Keyframe[] =
        split >= 1 || split <= 0
          ? [{ transform: transformAt(x) }, { transform: transformAt(x + lap) }]
          : [
              { transform: transformAt(x), offset: 0 },
              { transform: transformAt(lowest + lap), offset: split },
              { transform: transformAt(lowest), offset: split },
              { transform: transformAt(x), offset: 1 },
            ]
      cruise = track.animate(frames, { duration: cruiseMs, iterations: Infinity, easing: 'linear' })
      cruise.playbackRate = rate
    }

    const cloneList = () => {
      const copy = real.cloneNode(true) as HTMLElement
      copy.removeAttribute('aria-label')
      copy.removeAttribute('role')
      copy.setAttribute('aria-hidden', 'true')
      copy.dataset.clone = ''
      for (const link of Array.from(copy.querySelectorAll('a'))) link.tabIndex = -1
      for (const el of Array.from(copy.querySelectorAll('[id],[data-open]'))) {
        el.removeAttribute('id')
        el.removeAttribute('data-open')
      }
      return copy
    }

    // Measures the books and lays out the copies. Runs on mount and on resize, never per frame.
    const build = () => {
      stopCruise()
      const items = real.children
      count = items.length
      if (count === 0) return
      const first = items[0] as HTMLElement
      gap = parseFloat(getComputedStyle(track).columnGap) || 0
      const book = first.offsetWidth
      const step = count > 1 ? (items[1] as HTMLElement).offsetLeft - first.offsetLeft : book + gap
      const viewport = vp.clientWidth
      const keep = built ? (((nearestBook(x, geo) - side * count) % count) + count) % count : 0
      geo = { viewport, book, step }
      lap = count * step

      const wanted = clonesPerSide(viewport, lap)
      if (wanted !== side) {
        side = wanted
        before.replaceChildren(...Array.from({ length: side }, cloneList))
        after.replaceChildren(...Array.from({ length: side }, cloneList))
      }
      realStart = side * lap

      if (built) {
        x = centeredOffset(side * count + keep, geo)
      } else {
        // The same place the server's CSS centering put the real list, so nothing moves.
        x = realStart + (lap - gap) / 2 - viewport / 2
        built = true
      }
      render()
    }

    const cruising = (now: number) =>
      shouldCruise({
        reducedMotion: reduceQuery.matches,
        paused: pausedRef.current,
        hidden,
        offscreen,
        hovering,
        focused,
        touching,
        dragging,
        animating: glide !== null,
        bookOpen: openBook !== null,
        resting: now < restUntil,
      })

    const tick = (now: number) => {
      const dt = Math.min(64, now - lastFrame)
      lastFrame = now
      const wanted = cruising(now)

      if (glide) {
        const t = Math.min(1, (now - glide.start) / glide.duration)
        x = glide.from + (glide.to - glide.from) * easeOutQuart(t)
        const d = normalize()
        if (d) {
          glide.from += d
          glide.to += d
          glide.index += Math.round(d / geo.step)
        }
        render()
        if (t >= 1) {
          const done = glide.done
          glide = null
          rest()
          done?.()
        }
      } else if (wanted) {
        if (!cruise) startCruise()
        rate = approachSpeed(rate, 1, dt)
        if (rate > 0.98) rate = 1
        if (cruise) cruise.playbackRate = rate
      } else if (cruise) {
        rate = approachSpeed(rate, 0, dt)
        if (rate < 0.03) stopCruise()
        else cruise.playbackRate = rate
      }

      // Once the cruise is at full speed the compositor carries it: no more frames from here.
      if (glide || (wanted && rate < 1) || (!wanted && cruise)) {
        raf = requestAnimationFrame(tick)
      } else {
        raf = 0
        track.style.willChange = ''
      }
    }

    const wake = () => {
      if (raf || hidden || offscreen || !built) return
      lastFrame = performance.now()
      raf = requestAnimationFrame(tick)
    }

    function rest() {
      restUntil = performance.now() + REST_MS
      window.clearTimeout(restTimer)
      restTimer = window.setTimeout(wake, REST_MS + 20)
    }

    const glideTo = (index: number, duration: number, done?: () => void) => {
      stopCruise()
      track.style.willChange = 'transform'
      glide = {
        from: x,
        to: centeredOffset(index, geo),
        start: performance.now(),
        duration: reduceQuery.matches ? Math.min(duration, 300) : duration,
        index,
        done,
      }
      wake()
    }

    const go = (direction: -1 | 1) => {
      if (!built) return
      stopCruise()
      const base = glide ? glide.index : nearestBook(x, geo)
      glideTo(base + direction, 620)
    }

    // ── Opening a book with a tap: the first tap opens it, the second goes in. ──
    const closeBook = () => {
      if (!openBook) return
      openBook.removeAttribute('data-open')
      openBook = null
      rest()
    }
    const openOn = (li: HTMLElement) => {
      if (openBook && openBook !== li) openBook.removeAttribute('data-open')
      li.setAttribute('data-open', '')
      openBook = li
      wake()
    }

    // ── Dragging and swiping, with a little inertia and a snap to the nearest book. ──
    let down: { x0: number; start: number; lastX: number; lastT: number; v: number; id: number } | null = null
    let lastPointer = ''
    let suppressClick = false

    const onPointerDown = (e: PointerEvent) => {
      lastPointer = e.pointerType
      if (e.pointerType === 'touch') {
        touching = true
        window.clearTimeout(touchTimer)
        wake()
      }
      if (e.button !== 0 || !built) return
      // Grabbing the row stops it under the hand.
      stopCruise()
      const now = performance.now()
      down = { x0: e.clientX, start: x, lastX: e.clientX, lastT: now, v: 0, id: e.pointerId }
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!down || e.pointerId !== down.id) return
      const dx = e.clientX - down.x0
      if (!dragging && Math.abs(dx) > DRAG_THRESHOLD) {
        dragging = true
        glide = null
        track.style.willChange = 'transform'
        vp.setPointerCapture(e.pointerId)
        vp.classList.add('dragging')
        closeBook()
      }
      if (!dragging) return
      x = down.start - dx
      down.start += normalize()
      render()
      const now = performance.now()
      const dt = now - down.lastT
      if (dt > 0) {
        down.v = 0.8 * ((e.clientX - down.lastX) / dt) + 0.2 * down.v
        down.lastX = e.clientX
        down.lastT = now
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        window.clearTimeout(touchTimer)
        touchTimer = window.setTimeout(() => {
          touching = false
          rest()
        }, 300)
      }
      if (!down) return
      const velocity = down.v
      down = null
      if (!dragging) return
      dragging = false
      vp.classList.remove('dragging')
      suppressClick = true
      window.setTimeout(() => (suppressClick = false), 0)
      glideTo(nearestBook(x - velocity * 260, geo), 700)
    }

    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest('a')
      if (!link || !track.contains(link)) return
      if (suppressClick) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      const li = link.closest<HTMLElement>('.shelf-book')
      // A keyboard "click" (Enter) has no detail: it goes straight in.
      if (li && lastPointer === 'touch' && e.detail > 0 && !li.hasAttribute('data-open')) {
        e.preventDefault()
        e.stopPropagation()
        openOn(li)
        return
      }
      lastPointer = ''
      // A copy is plain markup without Next's link behavior: navigate the way the real one would.
      if (link.closest('[data-clone]')) {
        e.preventDefault()
        e.stopPropagation()
        router.push(link.getAttribute('href') ?? '/')
      }
    }
    const onDocumentPointerDown = (e: PointerEvent) => {
      if (openBook && !openBook.contains(e.target as Node)) closeBook()
    }

    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      hovering = true
      // The cruise runs on the compositor with no frames of ours: wake the loop to ease it out.
      wake()
    }
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      hovering = false
      rest()
    }

    // ── Keyboard: Tab walks the real books; the arrow keys walk the row, around the loop. ──
    const books = () => Array.from(track.querySelectorAll<HTMLElement>('.shelf-book'))
    const onFocusIn = (e: FocusEvent) => {
      focused = true
      wake()
      const li = (e.target as Element).closest<HTMLElement>('.shelf-book')
      if (!li || glide || !built) return
      const box = li.getBoundingClientRect()
      const frame = vp.getBoundingClientRect()
      if (box.left < frame.left + 24 || box.right > frame.right - 24) glideTo(books().indexOf(li), 560)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (e.relatedTarget instanceof Node && track.contains(e.relatedTarget)) return
      focused = false
      rest()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
      const li = (e.target as Element).closest<HTMLElement>('.shelf-book')
      if (!li || !built) return
      e.preventDefault()
      const direction = e.key === 'ArrowRight' ? 1 : -1
      const localIndex = Array.prototype.indexOf.call(real.children, li)
      const target = real.children[(localIndex + direction + count) % count] as HTMLElement
      const focusTarget = () => target.querySelector('a')?.focus({ preventScroll: true })
      glideTo(books().indexOf(li) + direction, 560, focusTarget)
    }
    const onDragStart = (e: DragEvent) => e.preventDefault()

    const onVisibility = () => {
      hidden = document.hidden
      if (hidden) {
        cancelAnimationFrame(raf)
        raf = 0
        stopCruise()
      }
      wake()
    }
    const io = new IntersectionObserver(([entry]) => {
      offscreen = !entry.isIntersecting
      if (offscreen) {
        cancelAnimationFrame(raf)
        raf = 0
        stopCruise()
      }
      wake()
    })
    io.observe(vp)

    let resizeFrame = 0
    const ro = new ResizeObserver(() => {
      if (!built) return
      cancelAnimationFrame(resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        glide = null
        build()
        wake()
      })
    })
    ro.observe(vp)
    ro.observe(real)

    // The copies and the first measure wait for an idle moment after hydration, so they do not
    // lengthen the page's first long task; until then the real list sits centered by CSS.
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 600 })
      : window.setTimeout(start, 200)
    function start() {
      build()
      wake()
    }
    vp.addEventListener('pointerdown', onPointerDown)
    vp.addEventListener('pointermove', onPointerMove)
    vp.addEventListener('pointerup', onPointerUp)
    vp.addEventListener('pointercancel', onPointerUp)
    vp.addEventListener('pointerenter', onPointerEnter)
    vp.addEventListener('pointerleave', onPointerLeave)
    vp.addEventListener('dragstart', onDragStart)
    track.addEventListener('click', onClick, true)
    track.addEventListener('focusin', onFocusIn)
    track.addEventListener('focusout', onFocusOut)
    track.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onDocumentPointerDown)
    document.addEventListener('visibilitychange', onVisibility)
    reduceQuery.addEventListener('change', wake)

    engine.current = { go, wake }

    return () => {
      engine.current = null
      cancelAnimationFrame(raf)
      cancelAnimationFrame(resizeFrame)
      cruise?.cancel()
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
      window.clearTimeout(restTimer)
      window.clearTimeout(touchTimer)
      io.disconnect()
      ro.disconnect()
      vp.removeEventListener('pointerdown', onPointerDown)
      vp.removeEventListener('pointermove', onPointerMove)
      vp.removeEventListener('pointerup', onPointerUp)
      vp.removeEventListener('pointercancel', onPointerUp)
      vp.removeEventListener('pointerenter', onPointerEnter)
      vp.removeEventListener('pointerleave', onPointerLeave)
      vp.removeEventListener('dragstart', onDragStart)
      track.removeEventListener('click', onClick, true)
      track.removeEventListener('focusin', onFocusIn)
      track.removeEventListener('focusout', onFocusOut)
      track.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onDocumentPointerDown)
      document.removeEventListener('visibilitychange', onVisibility)
      reduceQuery.removeEventListener('change', wake)
      before.replaceChildren()
      after.replaceChildren()
      track.style.transform = ''
      track.style.willChange = ''
    }
  }, [router])

  const togglePause = () => {
    const value = !pausedRef.current
    pausedRef.current = value
    setPaused(value)
    engine.current?.wake()
  }

  return (
    <>
      {/* The controls sit in the space the shelf always had above it; only the buttons take the
          pointer, so an open cover rising into this strip still answers to it. */}
      <div className="pointer-events-none relative z-[4] flex h-11 items-center justify-end gap-2 px-4">
        {!reduced && (
          <button
            type="button"
            onClick={togglePause}
            className={cn(
              'pointer-events-auto inline-flex h-11 items-center rounded-full border border-(--wall-rule) bg-(--wall) px-4 font-body text-[13px] font-medium text-ink-900',
              'shadow-[0_2px_8px_-4px_rgba(40,22,8,.35)] cursor-pointer',
              'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--gold)',
            )}
          >
            {paused ? resume : pause}
          </button>
        )}
        <ArrowButton label={previous} direction={-1} onClick={() => engine.current?.go(-1)} />
        <ArrowButton label={next} direction={1} onClick={() => engine.current?.go(1)} />
      </div>
      <div ref={viewportRef} role="region" aria-roledescription={carousel} aria-label={label} className="shelf-viewport relative z-[2] pt-6 sm:pt-8">
        <div ref={trackRef} className="shelf-track flex w-max items-end gap-3 sm:gap-4">
          <div ref={beforeRef} aria-hidden className="shelf-copies absolute right-full bottom-0 flex items-end gap-3 sm:gap-4 pr-3 sm:pr-4" />
          <ul ref={realRef} role="list" aria-label={label} className="contents">
            {children}
          </ul>
          <div ref={afterRef} aria-hidden className="shelf-copies absolute left-full bottom-0 flex items-end gap-3 sm:gap-4 pl-3 sm:pl-4" />
        </div>
      </div>
    </>
  )
}

function ArrowButton({ label, direction, onClick }: { label: string; direction: -1 | 1; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'pointer-events-auto inline-flex h-11 w-11 items-center justify-center rounded-full border border-(--wall-rule) bg-(--wall) text-ink-900',
        'shadow-[0_2px_8px_-4px_rgba(40,22,8,.35)] cursor-pointer transition-transform duration-150 ease-out active:scale-[.94]',
        'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--gold)',
      )}
    >
      <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={direction < 0 ? 'M15 18l-6-6 6-6' : 'M9 6l6 6-6 6'} />
      </svg>
    </button>
  )
}
