'use client'

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { useGameStore } from '@/store/GameStore'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { cn } from '@/lib/cn'
import { moveLabel } from '@/lib/coach-message'
import { isTypingTarget } from '@/lib/lesson-reader'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { describePosition, hintedPiece, opponentMoveToAnnounce, parseTypedMove, type PieceGroup } from '@/lib/typed-move'
import { ChevronDown, Keyboard } from 'lucide-react'
import { setKeyboardMoveOpen, useKeyboardMoveOpen } from '@/lib/keyboard-move-preference'
import { useCourseLanguage } from './CourseLanguage'

// Playing a line without a mouse, along the arrow or from memory, as Lichess's keyboard input
// does: the student types the move (Cf3, Nf3, e4, O-O, g1f3) and it goes through the same store action as a move dragged on
// the board, so right, wrong, hints and scoring are the same. A typo or an impossible move never
// reaches the store: it is not a move, so it is not a mistake. The coach's verdict and comment are
// already read out by the page (`Words`); this adds what only the board showed: the opponent's
// reply when its comment does not name it, and the square a piece hint marks.
// Closed by default, as one quiet line: most students use the mouse or a finger. It opens on a
// click, when Tab reaches it, or with "/", and stays open for the visit once opened. The live
// region sits outside the panel, so the announcements are made even while it is closed.
// On a touch screen even that line stays out of sight until focused, so the screen reader still
// reaches it and the tap-and-drag layout does not change.
export function KeyboardMove() {
  const { t, locale } = useI18n()
  const k = t.chess.keyboard
  const courseLanguage = useCourseLanguage()
  const style = useNotationStyle()
  const fen = useGameStore((s) => s.fen)
  const status = useGameStore((s) => s.status)
  const mode = useGameStore((s) => s.mode)
  const playerColor = useGameStore((s) => s.playerColor)
  const exerciseMoves = useGameStore((s) => s.exerciseMoves)
  const currentNodeId = useGameStore((s) => s.currentNodeId)
  const comment = useGameStore((s) => s.comment)
  const hintLevel = useGameStore((s) => s.hintLevel)
  const guided = useGameStore((s) => s.guided)
  const handlePlayerMove = useGameStore((s) => s.handlePlayerMove)
  const playNextMove = useGameStore((s) => s.playNextMove)

  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // Tab has just opened the panel: Enter then means "go on", not "close what I opened".
  const openedByTab = useRef(false)
  const id = useId()
  const open = useKeyboardMoveOpen()

  const sideToMove = fen.split(' ')[1] === 'b' ? 'black' : 'white'
  const myTurn = (mode === 'practice' || guided) && sideToMove === playerColor && (status === 'idle' || status === 'error')
  // Along the arrow the other side's move waits for "next": Enter in the empty field plays it, so
  // the whole line can be played without leaving the field.
  const replyWaits = guided && !myTurn && status === 'idle'
  const canSubmit = myTurn || replyWaits

  // "/" jumps to the field from anywhere on the page, but not while typing elsewhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (isTypingTarget(event.target as HTMLElement | null)) return
      event.preventDefault()
      setKeyboardMoveOpen(true)
      // The panel is shown on the next render; a hidden field cannot take focus.
      requestAnimationFrame(() => inputRef.current?.focus())
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const current = exerciseMoves.find((m) => m.id === currentNodeId)
  const named = (san: string, fenAfter: string) => formatMoves(moveLabel(san, fenAfter, courseLanguage), style, courseLanguage)

  // Said once per change by the polite live region below.
  let announcement = ''
  const reply = opponentMoveToAnnounce(current, status, comment)
  if (reply) announcement = format(k.opponent, { move: named(reply.san, reply.fen) })
  const next = exerciseMoves.find((m) => m.parentId === currentNodeId)
  // The arrow is only on the board: said here for whoever cannot see it.
  if (guided && myTurn && next) announcement = `${announcement} ${format(k.arrow, { move: named(next.san, next.fen) })}`.trim()
  if (replyWaits && open) announcement = k.waitReply
  if (hintLevel === 1) {
    const hinted = next ? hintedPiece(fen, next.san) : null
    if (hinted) announcement = format(k.hintSquare, { square: hinted.square, piece: k.pieces[hinted.piece].one.toLowerCase() })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (replyWaits && !text.trim()) {
      setError(null)
      playNextMove()
      return
    }
    if (!myTurn) {
      setError(replyWaits ? k.waitReply : guided && status === 'completed' ? t.chess.narration.watchDone : k.wait)
      return
    }
    const result = parseTypedMove(text, fen, [courseLanguage, locale])
    if (!result.ok) {
      const input = text.trim()
      setError(result.reason === 'empty' ? k.empty : format(k[result.reason], { input }))
      return
    }
    setError(null)
    setText('')
    handlePlayerMove(result.move.from, result.move.to, result.move.promotion)
  }

  return (
    <div className="mt-5 [@media(pointer:coarse)]:sr-only [@media(pointer:coarse)]:focus-within:not-sr-only">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => {
          if (open && openedByTab.current) inputRef.current?.focus()
          else setKeyboardMoveOpen(!open)
          openedByTab.current = false
        }}
        onBlur={() => {
          openedByTab.current = false
        }}
        // Reached with Tab (not a click, which toggles on its own): open, the student is on the keyboard.
        onFocus={(event) => {
          if (open || !event.currentTarget.matches(':focus-visible')) return
          openedByTab.current = true
          setKeyboardMoveOpen(true)
        }}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-[6px] text-caption font-semibold text-ink-500 hover:text-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Keyboard className="h-4 w-4" aria-hidden />
        {k.label}
        <kbd className="nb-kbd [@media(pointer:coarse)]:hidden" aria-hidden>
          /
        </kbd>
        <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      <div id={`${id}-panel`} hidden={!open} className="mt-2">
        <form onSubmit={submit} className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-move`} className="sr-only">
            {k.field}
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id={`${id}-move`}
              type="text"
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                if (error) setError(null)
              }}
              placeholder={k.placeholder}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-error`}
              aria-keyshortcuts="/"
              className={cn(
                'min-w-0 flex-1 h-10 rounded-[6px] border bg-surface-card px-3 font-mono text-caption text-ink-900 placeholder:text-ink-400',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                error ? 'border-margin-ink' : 'border-border-subtle',
              )}
            />
            <button
              type="submit"
              aria-disabled={!canSubmit}
              className={cn(
                'h-10 shrink-0 rounded-[6px] border border-border-subtle bg-surface-card px-4 text-caption font-semibold text-ink-800',
                'hover:bg-paper-edge/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                !canSubmit && 'opacity-60',
              )}
            >
              {k.play}
            </button>
          </div>
          <p id={`${id}-error`} aria-live="polite" className={cn('text-caption leading-snug text-margin-ink', !error && 'sr-only')}>
            {error ?? ''}
          </p>
        </form>

        <PositionText fen={fen} />
      </div>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}

// The position as text, on demand: each side's pieces and whose move it is.
function PositionText({ fen }: { fen: string }) {
  const { t, locale } = useI18n()
  const k = t.chess.keyboard
  const position = useMemo(() => describePosition(fen), [fen])
  const side = (groups: PieceGroup[]) =>
    groups.map((g) => `${plural(locale, g.squares.length, k.pieces[g.piece])}: ${g.squares.join(', ')}`).join('; ')

  return (
    <details className="mt-3 text-caption text-ink-700">
      <summary className="w-fit cursor-pointer rounded-[4px] font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {k.readPosition}
      </summary>
      <div className="mt-2 space-y-1 leading-relaxed">
        <p>{k.toMove[position.toMove]}</p>
        <p>
          <span className="font-semibold">{k.sides.white}:</span> {side(position.white)}.
        </p>
        <p>
          <span className="font-semibold">{k.sides.black}:</span> {side(position.black)}.
        </p>
      </div>
    </details>
  )
}
