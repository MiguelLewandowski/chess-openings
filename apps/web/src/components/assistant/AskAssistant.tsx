'use client'

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { ASSISTANT_QUESTION_MAX_LENGTH, type AssistantAnswer, type AssistantArrow, type AssistantPreview, type AssistantSource } from '@chess-openings/domain'
import { useCourseLanguage } from '@/components/chess/CourseLanguage'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { askAssistant, type AssistantOutcome, type AssistantQuestion } from '@/lib/assistant-stream'
import './assistant.css'

export interface AskAssistantProps extends Pick<AssistantQuestion, 'exerciseId' | 'moves' | 'quick'> {
  // The move the answer is about, to draw on the board; null takes the arrow away.
  onArrow?: (arrow: AssistantArrow | null) => void
}

// The one line at the foot of a lesson's sheet, and the panel it opens over the sheet. The parent
// is positioned (`.ls-sheet` is). A new position on the board starts it over.
export function AskAssistant(props: AskAssistantProps) {
  return <Assistant key={`${props.exerciseId} ${props.moves.join(' ')}`} {...props} />
}

function Assistant(props: AskAssistantProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLButtonElement>(null)

  const close = () => {
    props.onArrow?.(null)
    setOpen(false)
    opener.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <button ref={opener} type="button" className="as-invite" aria-expanded={open} onClick={() => setOpen(true)}>
        {t.assistant.invite}
      </button>
      {open && <Panel {...props} onClose={close} />}
    </>
  )
}

type Step = { name: 'asking' } | { name: 'waiting'; preview: AssistantPreview | null } | { name: 'done'; outcome: AssistantOutcome }

function Panel({ exerciseId, moves, quick, onArrow, onClose }: AskAssistantProps & { onClose: () => void }) {
  const { t, locale } = useI18n()
  const text = t.assistant
  const [step, setStep] = useState<Step>({ name: 'asking' })
  const [question, setQuestion] = useState('')
  const panel = useRef<HTMLElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const request = useRef<AbortController | null>(null)
  const titleId = useId()

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    // The field is gone while the answer comes: the focus stays in the panel, or the arrows would turn the lesson's page.
    if (step.name === 'asking') field.current?.focus({ preventScroll: true })
    else panel.current?.focus({ preventScroll: true })
  }, [step.name])

  const send = async (event?: FormEvent) => {
    event?.preventDefault()
    const asked = question.trim()
    if (!asked) return field.current?.focus()
    const controller = new AbortController()
    request.current = controller
    setStep({ name: 'waiting', preview: null })
    const outcome = await askAssistant(
      { exerciseId, moves, question: asked, language: locale, ...(quick && { quick }) },
      (preview) => {
        if (controller.signal.aborted) return
        setStep({ name: 'waiting', preview })
        onArrow?.(preview.arrow)
      },
      controller.signal,
    )
    if (controller.signal.aborted) return
    onArrow?.(outcome.type === 'answer' ? outcome.answer.arrow : null)
    setStep({ name: 'done', outcome })
  }

  const again = () => {
    onArrow?.(null)
    // A question that got no answer is still there to send again.
    if (step.name === 'done' && step.outcome.type === 'answer') setQuestion('')
    setStep({ name: 'asking' })
  }

  // The keys of the lesson stay out while the panel is open.
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Escape') onClose()
  }

  return (
    <section ref={panel} className="as-panel" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="as-head">
        <h2 id={titleId}>{text.title}</h2>
        <button type="button" aria-label={text.close} onClick={onClose}>
          <X aria-hidden />
        </button>
      </header>
      {step.name === 'asking' ? (
        <form className="as-form" onSubmit={(event) => void send(event)}>
          <label htmlFor={`${titleId}-field`}>{text.label}</label>
          <textarea
            ref={field}
            id={`${titleId}-field`}
            rows={3}
            maxLength={ASSISTANT_QUESTION_MAX_LENGTH}
            placeholder={text.example}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              void send()
            }}
          />
          <button type="submit" className="as-send">
            {text.ask}
          </button>
        </form>
      ) : (
        <>
          <div className="as-body" aria-live="polite" aria-busy={step.name === 'waiting'}>
            <p className="as-question">{question.trim()}</p>
            {step.name === 'waiting' ? (
              <>
                {step.preview && <p className="as-text">{step.preview.text}</p>}
                <p className="as-note">{text.waiting}</p>
              </>
            ) : (
              <Outcome outcome={step.outcome} />
            )}
          </div>
          {step.name === 'done' && step.outcome.type !== 'limit' && (
            <footer className="as-foot">
              {step.outcome.type === 'answer' && step.outcome.answer.source && <Source source={step.outcome.answer.source} />}
              <button type="button" className="as-again" onClick={again}>
                {text.another}
              </button>
            </footer>
          )}
        </>
      )}
    </section>
  )
}

function Outcome({ outcome }: { outcome: AssistantOutcome }) {
  const text = useI18n().t.assistant
  if (outcome.type === 'limit') return <p className="as-text">{outcome.text}</p>
  if (outcome.type === 'failed') return <p className="as-text">{outcome.tooFast ? text.tooFast : text.failed}</p>
  return <Answer answer={outcome.answer} />
}

function Answer({ answer: { text: written, origin, quick, refusal, source, line } }: { answer: AssistantAnswer }) {
  const text = useI18n().t.assistant
  const spoken = useCourseLanguage()
  return (
    <>
      <p className="as-text">{written}</p>
      {refusal === 'none' && (
        <p className="as-note">
          {text.origins[origin]}
          {quick && origin !== 'lecture' && origin !== 'general' ? `, ${text.quick}` : ''}
          {/* The words of the class, in the language of the class. */}
          {source?.quote && origin !== 'general' && <q lang={spoken}>{source.quote}</q>}
        </p>
      )}
      {line && !source && <p className="as-note">{format(text.line, { moves: line.label })}</p>}
    </>
  )
}

function Source({ source: { url, title, same, minute } }: { source: AssistantSource }) {
  const text = useI18n().t.assistant
  return (
    <a className="as-source" href={url} target="_blank" rel="noopener noreferrer" title={title}>
      <span>{format(same ? text.same : text.near, { minute })}</span>
      <ExternalLink aria-hidden />
      <span className="sr-only">{text.newTab}</span>
    </a>
  )
}
