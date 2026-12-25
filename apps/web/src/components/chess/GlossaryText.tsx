'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { GLOSSARY, glossarySegments, glossaryTerm, placeTip, plain } from '@/lib/glossary'
import type { Language } from '@chess-openings/domain'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { findSquareMentions } from '@/lib/comment-squares'
import { useCourseLanguage } from './CourseLanguage'
import { SquareText, useShowOnBoard } from './SquareText'

// A lesson comment with its chess concepts marked. Each marked term is a button: hovering or
// focusing it with the keyboard shows a small card with the definition; on a phone a tap opens
// it and a tap elsewhere (or Esc) closes it. Only the first time a concept appears in a comment
// is marked, so the text stays readable. The glossary is the one of the text's language: by
// default the course's on screen (its comments), or the interface's outside a course. The comment
// does not wait for it: the words are there from the first paint, and the marks come when the
// glossary does, without moving a letter.
// `onBoard`: the comment of the board beside it, whose cited squares ("e4", "Cf3", "a coluna h")
// are marked in the text and shown on the board.
export function GlossaryText({ text, language, onBoard = false }: { text: string; language?: Language; onBoard?: boolean }) {
  const courseLanguage = useCourseLanguage()
  const textLanguage = language ?? courseLanguage
  const glossary = GLOSSARY[textLanguage]
  const ready = useSyncExternalStore(glossary.subscribe, () => glossary.current() !== null, () => false)
  useEffect(() => {
    void glossary.load()
  }, [glossary])
  const segments = useMemo(() => (ready ? glossarySegments(text, textLanguage) : [plain(text)]), [ready, text, textLanguage])
  const mentions = useMemo(
    () => (onBoard ? segments.flatMap((segment) => (segment.kind === 'term' ? [] : findSquareMentions(segment.text))) : []),
    [onBoard, segments],
  )
  const source = useShowOnBoard(mentions)
  return (
    <>
      {segments.map((segment, index) =>
        segment.kind === 'term' ? (
          <GlossaryTerm key={index} termId={segment.termId} language={textLanguage}>
            {segment.text}
          </GlossaryTerm>
        ) : onBoard ? (
          <SquareText key={index} text={segment.text} source={source} />
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}

// Only one card open at a time, across every comment on the screen.
let openTip: { id: string; close: () => void } | null = null

const HOVER_OPEN_MS = 120
const HOVER_CLOSE_MS = 150

const subscribeNothing = () => () => {}

function GlossaryTerm({ termId, language, children }: { termId: string; language: Language; children: string }) {
  const term = glossaryTerm(termId, language)
  const notation = useNotationStyle()
  const tipId = useId()
  const buttonRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLSpanElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastPointer = useRef<string>('mouse')
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  // The card lives in <body> (outside the comment's live region and its overflow); that needs
  // the DOM, so it renders only in the browser.
  const inBrowser = useSyncExternalStore(subscribeNothing, () => true, () => false)

  const clearTimer = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])

  const close = useCallback(() => {
    clearTimer()
    setOpen(false)
    setPosition(null)
    if (openTip?.id === tipId) openTip = null
  }, [clearTimer, tipId])

  const show = useCallback(() => {
    clearTimer()
    if (openTip && openTip.id !== tipId) openTip.close()
    openTip = { id: tipId, close }
    setOpen(true)
  }, [clearTimer, close, tipId])

  const later = (action: () => void, ms: number) => {
    clearTimer()
    timer.current = setTimeout(action, ms)
  }

  const reposition = useCallback(() => {
    const button = buttonRef.current
    const tip = tipRef.current
    if (!button || !tip) return
    // A term that wraps onto two lines has two boxes; the card points at the first one.
    const anchor = button.getClientRects()[0] ?? button.getBoundingClientRect()
    const { top, left } = placeTip(anchor, tip.getBoundingClientRect(), {
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    })
    setPosition({ top, left })
  }, [])

  // Measured before paint, so the card never flashes in the wrong place.
  useLayoutEffect(() => {
    if (open) reposition()
  }, [open, reposition])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (!buttonRef.current?.contains(target) && !tipRef.current?.contains(target)) close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [open, close, reposition])

  useEffect(() => clearTimer, [clearTimer])

  if (!term) return <>{children}</>

  const hoverIn = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse') later(show, HOVER_OPEN_MS)
  }
  const hoverOut = (event: React.PointerEvent) => {
    if (event.pointerType === 'mouse') later(close, HOVER_CLOSE_MS)
  }

  return (
    <>
      {/* Not a <button>: a browser lays one out as a block of its own, so a term of two words could
          not break across lines like the words around it, and marking it would move them. */}
      <span
        ref={buttonRef}
        role="button"
        tabIndex={0}
        aria-describedby={tipId}
        aria-expanded={open}
        onPointerDown={(event) => {
          lastPointer.current = event.pointerType
        }}
        onPointerEnter={hoverIn}
        onPointerLeave={hoverOut}
        onClick={() => {
          // A mouse already opened it on hover: the click keeps it open. A tap toggles it.
          if (lastPointer.current === 'mouse' || !open) show()
          else close()
          lastPointer.current = 'mouse'
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          show()
        }}
        onFocus={(event) => {
          // Keyboard focus only; a tap also focuses, and the click above handles it.
          if (event.currentTarget.matches(':focus-visible')) show()
        }}
        onBlur={close}
        className="relative cursor-help rounded-[3px] underline decoration-dotted decoration-accent/55 decoration-[1.5px] underline-offset-[3px] transition-[background-color,text-decoration-color] duration-150 hover:decoration-accent hover:bg-accent-subtle aria-expanded:decoration-accent aria-expanded:bg-accent-subtle pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:-inset-x-1 pointer-coarse:after:content-['']"
      >
        {children}
      </span>
      {inBrowser &&
        createPortal(
          <span
            ref={tipRef}
            id={tipId}
            role="tooltip"
            hidden={!open}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') clearTimer()
            }}
            onPointerLeave={hoverOut}
            style={position ? { top: position.top, left: position.left } : { top: 0, left: 0, visibility: 'hidden' }}
            className="glossary-tip fixed z-50 block w-[min(18rem,calc(100vw-1rem))] rounded-[10px] border border-border-default bg-surface-card px-3.5 py-3 text-left shadow-lg"
          >
            <span className="block font-display font-semibold text-caption leading-tight text-ink-900 first-letter:uppercase">{term.term}</span>
            <span className="mt-0.5 block text-caption leading-snug text-ink-700">{formatMoves(term.definition, notation, language)}</span>
          </span>,
          document.body,
        )}
    </>
  )
}
