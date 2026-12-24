'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { parseTypedMove } from '@/lib/typed-move'
import { useGameStore } from '@/store/GameStore'
import { useCourseLanguage } from './CourseLanguage'

// Writing the move is another way of playing it, for whoever does not use the mouse. The field
// takes the place of the row of actions and closes with the move or with Esc. A typo or an
// impossible move is not a move: it only gets its notice.
export function TypedMove({ first, onClose }: { first: string; onClose: () => void }) {
  const { t, locale } = useI18n()
  const m = t.play.typed
  const courseLanguage = useCourseLanguage()
  const fen = useGameStore((s) => s.fen)
  const handlePlayerMove = useGameStore((s) => s.handlePlayerMove)
  const [text, setText] = useState(first)
  const [note, setNote] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const id = useId()

  useEffect(() => {
    input.current?.focus()
    input.current?.setSelectionRange(9, 9)
  }, [])

  const close = () => {
    const sheet = input.current?.closest<HTMLElement>('.ls-sheet')
    onClose()
    sheet?.focus({ preventScroll: true })
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const result = parseTypedMove(text, fen, [courseLanguage, locale])
    if (!result.ok) {
      if (result.reason !== 'empty') setNote(format(m[result.reason], { input: text.trim() }))
      input.current?.select()
      return
    }
    close()
    handlePlayerMove(result.move.from, result.move.to, result.move.promotion)
  }

  return (
    <>
      <form className="ls-pen" onSubmit={submit}>
        <label htmlFor={id} className="sr-only">
          {m.label}
        </label>
        <input
          ref={input}
          id={id}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && close()}
          placeholder={m.label}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
        />
        <button type="submit" className="ls-button" data-go>
          {m.play}
        </button>
      </form>
      <p className="ls-note" role="status">
        {note}
      </p>
    </>
  )
}
