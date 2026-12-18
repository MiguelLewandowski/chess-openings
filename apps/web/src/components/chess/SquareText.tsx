'use client'

import { useEffect, useId, useMemo, useRef } from 'react'
import { splitBySquares, type SquareMention } from '@/lib/comment-squares'
import { useCommentSquares } from '@/store/CommentSquaresStore'

type Mention = Pick<SquareMention, 'kind' | 'squares'>

// Puts a text's cited squares on the board while the text is on screen; returns the text's id,
// which its marked squares use to point at the board.
export function useShowOnBoard(mentions: Mention[]): string {
  const source = useId()
  const show = useCommentSquares((s) => s.show)
  const hide = useCommentSquares((s) => s.hide)
  // The squares themselves, not the array: a re-render with the same text changes nothing.
  const key = JSON.stringify(mentions)
  useEffect(() => {
    const cited: Mention[] = JSON.parse(key)
    if (cited.length === 0) return
    show(source, cited)
    return () => hide(source)
  }, [key, source, show, hide])
  return source
}

// Text whose squares ("e4", "Cf3", "a coluna h") are marked and tied to the board: hovering one
// with the mouse, or tapping it, draws its square stronger on the board. The words stay as they
// are (a screen reader still reads "e4"); the mark is only a visual link.
export function SquareText({ text, source }: { text: string; source: string }) {
  const segments = useMemo(() => splitBySquares(text), [text])
  return (
    <>
      {segments.map((segment, index) =>
        segment.kind === 'mention' ? (
          <SquareRef key={index} source={source} squares={segment.squares}>
            {segment.text}
          </SquareRef>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}

function SquareRef({ source, squares, children }: { source: string; squares: string[]; children: string }) {
  const id = squares.join(' ')
  const active = useCommentSquares((s) => s.focused?.source === source && s.focused.squares.join(' ') === id)
  const focus = useCommentSquares((s) => s.focus)
  const blur = useCommentSquares((s) => s.blur)
  const pointer = useRef('mouse')
  return (
    <span
      data-square={id}
      data-active={active || undefined}
      className="square-ref"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') focus(source, squares)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') blur(source)
      }}
      onPointerDown={(event) => {
        pointer.current = event.pointerType
      }}
      // A mouse already showed it on hover: the click keeps it. A tap toggles it.
      onClick={() => (active && pointer.current !== 'mouse' ? blur(source) : focus(source, squares))}
    >
      {children}
    </span>
  )
}
