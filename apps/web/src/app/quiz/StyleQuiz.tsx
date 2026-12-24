'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  STYLE_QUIZ,
  optionOrder,
  revealAnswer,
  scoreStyleQuiz,
  type BoardQuestion,
  type PreferenceQuestion,
  type StyleArchetype,
  type StyleQuizResult,
} from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { localizedPath } from '@/i18n/negotiate'
import type { Messages } from '@/i18n/messages'
import { buttonClasses } from '@/components/ui'
import { BookOffer } from '@/components/shelf/BookOffer'
import { StyleCard } from '@/components/chess/StyleCard'
import { saveUserArchetype } from '@/app/actions/auth.actions'
import { ShareActions } from '@/app/diagnostico/ShareActions'
import { cleanCardName, quizMove, styleCard, styleCardImagePath, styleCardPath } from '@/lib/style-card'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import type { BookOfferView } from '@/lib/book-offer'
import { cn } from '@/lib/cn'
import type { QuizBookReason } from '@/lib/quiz-book'
import { firstSkipped, nextQuestion, quizTally } from '@/lib/style-quiz-flow'
import { QuizBoard } from './QuizBoard'

type QuizText = Messages['quiz']
// The book each result hands over; null when the catalog did not answer.
export type QuizBooks = Record<StyleArchetype, { book: BookOfferView; reason: QuizBookReason; href: string; playable: boolean } | null>
type BoardText = QuizText['questions'][BoardId]
type PreferenceText = QuizText['questions']['showOff']
type BoardId = 'karpov1990' | 'petrosian1979' | 'kasparov2003' | 'carlsen2010'

// The same key the catalog's header reads to show the student's style (UserProfile).
const STORAGE_KEY = 'chess_style_archetype'
const TOTAL = STYLE_QUIZ.length
const QUESTION_IDS = STYLE_QUIZ.map((q) => q.id)

export function StyleQuiz({ signedIn, defaultName, books }: { signedIn: boolean; defaultName: string; books: QuizBooks }) {
  const { t } = useI18n()
  const text = t.quiz
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [revealed, setRevealed] = useState(false)
  const [result, setResult] = useState<StyleQuizResult | null>(null)
  const [saved, setSaved] = useState(false)
  // Back from a provisional result to answer only the skipped questions.
  const [onlySkipped, setOnlySkipped] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Each new screen (question, reveal, result) moves the focus to its heading, so a screen
  // reader announces it and the keyboard starts from the top of the new content.
  const firstScreen = useRef(true)
  useEffect(() => {
    if (firstScreen.current) {
      firstScreen.current = false
      return
    }
    headingRef.current?.focus()
  }, [index, revealed, result])

  const finish = useCallback(
    (final: Record<string, string>) => {
      const scored = scoreStyleQuiz(final)
      setResult(scored)
      window.scrollTo({ top: 0 })
      try {
        localStorage.setItem(STORAGE_KEY, scored.archetype)
      } catch {
        // Private mode: the result still shows, it just is not remembered here.
      }
      if (signedIn) void saveUserArchetype(scored.archetype).then((r) => setSaved(r.success))
    },
    [signedIn],
  )

  const advance = useCallback(
    (final: Record<string, string>) => {
      setRevealed(false)
      const next = nextQuestion(index, final, QUESTION_IDS, onlySkipped)
      if (next === null) finish(final)
      else setIndex(next)
    },
    [index, finish, onlySkipped],
  )

  const question = STYLE_QUIZ[index]

  function choose(optionId: string) {
    const next = { ...answers, [question.id]: optionId }
    setAnswers(next)
    if (question.kind === 'board') setRevealed(true)
    else advance(next)
  }

  function restart() {
    setAnswers({})
    setIndex(0)
    setRevealed(false)
    setResult(null)
    setSaved(false)
    setOnlySkipped(false)
  }

  function answerSkipped() {
    const first = firstSkipped(answers, QUESTION_IDS)
    if (first === null) return
    setIndex(first)
    setOnlySkipped(true)
    setRevealed(false)
    setResult(null)
    setSaved(false)
  }

  if (result) {
    return <QuizResult result={result} offer={books[result.archetype]} text={text} signedIn={signedIn} saved={saved} defaultName={defaultName} onRestart={restart} onAnswerSkipped={answerSkipped} headingRef={headingRef} />
  }

  const skip = !revealed && (
    <button type="button" onClick={() => advance(answers)} className={buttonClasses({ variant: 'ghost', size: 'sm', className: '-ml-3' })}>
      {text.skip}
    </button>
  )

  return (
    <div>
      <Progress n={index + 1} text={text} />
      {question.kind === 'board' ? (
        <BoardStep
          key={question.id}
          question={question}
          qText={text.questions[question.id as BoardId] as BoardText}
          text={text}
          chosen={answers[question.id] ?? null}
          revealed={revealed}
          onChoose={choose}
          onNext={() => advance(answers)}
          last={nextQuestion(index, answers, QUESTION_IDS, onlySkipped) === null}
          headingRef={headingRef}
          skip={skip}
        />
      ) : (
        <PreferenceStep
          key={question.id}
          question={question}
          qText={text.questions[question.id as 'showOff'] as PreferenceText}
          intro={index === 0 ? text.meta.description : null}
          text={text}
          onChoose={choose}
          headingRef={headingRef}
          skip={skip}
        />
      )}
    </div>
  )
}

function Progress({ n, text }: { n: number; text: QuizText }) {
  return (
    <div className="mb-5 flex items-center gap-4">
      <div
        role="progressbar"
        aria-label={text.progressLabel}
        aria-valuemin={1}
        aria-valuemax={TOTAL}
        aria-valuenow={n}
        className="flex flex-1 gap-1"
      >
        {QUESTION_IDS.map((id, i) => (
          <span key={id} className={cn('h-1 flex-1', i < n - 1 ? 'bg-ink-700' : i === n - 1 ? 'bg-ribbon' : 'bg-border-subtle')} />
        ))}
      </div>
      <span className="font-display italic text-caption text-ink-600">{format(text.progress, { n, total: TOTAL })}</span>
    </div>
  )
}

function BoardStep({
  question,
  qText,
  text,
  chosen,
  revealed,
  onChoose,
  onNext,
  last,
  headingRef,
  skip,
}: {
  question: BoardQuestion
  qText: BoardText
  text: QuizText
  chosen: string | null
  revealed: boolean
  onChoose: (id: string) => void
  onNext: () => void
  last: boolean
  headingRef: React.RefObject<HTMLHeadingElement | null>
  skip: ReactNode
}) {
  const side = question.sideToMove === 'w' ? text.toMoveWhite : text.toMoveBlack
  const options = useMemo(() => optionOrder(question), [question])
  const chosenOption = revealed ? (options.find((o) => o.id === chosen) ?? null) : null
  const masterOption = options.find((o) => o.san === question.masterMove) ?? null
  const reveal = chosenOption ? revealAnswer(question, chosenOption.san) : null
  const { locale } = useI18n()
  const notation = useNotationStyle()
  const masterLabel = quizMove(question, question.masterMove, locale)
  const arrows = useMemo(() => options.map((o) => ({ from: o.from, to: o.to })), [options])
  const optionNotes = qText.options as Record<string, string>
  const masterAt = qText.credit.indexOf(question.master)

  function onMove(from: string, to: string) {
    const option = options.find((o) => o.from === from && o.to === to)
    if (option) onChoose(option.id)
  }

  // After the answer only the moves that matter stay: the player's and the master's.
  const shown = revealed ? options.filter((o) => o.id === chosen || o.san === question.masterMove) : options

  return (
    // The board takes the height the walnut bar, the progress and the hint leave: 1280x720 needs no scroll.
    <div className="grid grid-cols-1 items-start gap-x-10 gap-y-4 md:grid-cols-[min(50%,calc(100dvh-13rem))_minmax(0,1fr)] md:grid-rows-[auto_1fr]">
      <div className="md:col-start-2">
        <p className="font-display text-body text-ink-600 leading-snug">
          {masterAt >= 0 ? (
            <>
              <i>{qText.credit.slice(0, masterAt)}</i>
              <b className="font-semibold text-ink-900">{question.master}</b>
              <i>{qText.credit.slice(masterAt + question.master.length)}</i>
            </>
          ) : (
            <i>{qText.credit}</i>
          )}{' '}
          <i>{side}</i>
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          aria-live="polite"
          className="font-display font-medium text-sub sm:text-title leading-[1.12] tracking-[-0.01em] text-ink-900 mt-1.5 outline-none text-balance"
        >
          {reveal && chosenOption ? (
            reveal.matchesMaster ? (
              <Reveal template={text.revealSame} move={quizMove(question, chosenOption.san, locale)} master={question.master} />
            ) : (
              <Reveal template={text.revealOther} move={masterLabel} master={question.master} />
            )
          ) : (
            <>
              {qText.prompt} {text.whatDoYouPlay}
            </>
          )}
        </h1>
      </div>

      <div className="w-full max-w-[560px] mx-auto md:mx-0 md:col-start-1 md:row-span-2 md:row-start-1">
        <QuizBoard
          fen={question.fen}
          orientation={question.sideToMove === 'w' ? 'white' : 'black'}
          options={arrows}
          chosen={chosenOption ? { from: chosenOption.from, to: chosenOption.to } : null}
          master={chosenOption && masterOption ? { from: masterOption.from, to: masterOption.to } : null}
          label={format(text.boardLabel, { credit: qText.short, side })}
          onMove={onMove}
        />
        {!revealed && <p className="mt-2 font-display italic text-caption text-ink-600">{text.boardHint}</p>}
      </div>

      <div className="md:col-start-2">
        <ul className="border-t border-border-default">
          {shown.map((option) => {
            const isChosen = chosenOption?.id === option.id
            const isMaster = revealed && option.san === question.masterMove
            return (
              <li key={option.id} className="border-b border-border-default">
                <button
                  type="button"
                  disabled={revealed}
                  onClick={() => onChoose(option.id)}
                  aria-pressed={isChosen}
                  className={cn(
                    'w-full grid grid-cols-[88px_1fr] sm:grid-cols-[104px_1fr] gap-3 items-baseline text-left px-2 py-3 transition-colors',
                    'hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:hover:bg-transparent',
                  )}
                >
                  <span className={cn('font-display font-semibold text-sub', isMaster ? 'text-accent' : 'text-ink-900')}>
                    {quizMove(question, option.san, locale)}
                  </span>
                  <span className="text-body font-display text-ink-700 leading-snug">
                    {optionNotes[option.id]}
                    {revealed && (
                      <span className="block italic text-caption text-ink-600">
                        {[isMaster ? format(text.masterMove, { master: question.master }) : null, isChosen ? text.yourChoice : null]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {reveal ? (
          <div className="mt-4">
            <p className="font-display text-body leading-relaxed text-ink-700 max-w-[52ch]">
              {formatMoves(qText.note, notation, locale)}
              {reveal.bothPlayable && <> {text.bothPlayable}</>}
            </p>
            <button type="button" onClick={onNext} className={buttonClasses({ size: 'lg', className: 'mt-4' })}>
              {last ? text.seeResult : text.next}
            </button>
          </div>
        ) : (
          <div className="mt-2">{skip}</div>
        )}
      </div>
    </div>
  )
}

function Reveal({ template, move, master }: { template: string; move: string; master: string }) {
  return (
    <>
      {template.split(/(\{move\}|\{master\})/).map((piece, i) =>
        piece === '{move}' ? (
          <span key={i} className="text-accent">
            {move}
          </span>
        ) : piece === '{master}' ? (
          master
        ) : (
          piece
        ),
      )}
    </>
  )
}

function PreferenceStep({
  question,
  qText,
  intro,
  text,
  onChoose,
  headingRef,
  skip,
}: {
  question: PreferenceQuestion
  qText: PreferenceText
  // What the quiz is, for who lands on it from a link: over the first question only.
  intro: string | null
  text: QuizText
  onChoose: (id: string) => void
  headingRef: React.RefObject<HTMLHeadingElement | null>
  skip: ReactNode
}) {
  const optionTexts = qText.options as Record<string, string>
  return (
    <div className="mx-auto max-w-[760px] sm:pt-4">
      {intro && <p className="mb-5 font-display text-body text-ink-700">{intro}</p>}
      <div className="sheet-live px-4 pt-5 pb-3 sm:px-8 sm:pt-7 sm:pb-4">
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="border-b border-ribbon pb-4 font-display font-medium text-title sm:text-display leading-[1.06] tracking-[-0.015em] text-ink-900 outline-none text-balance"
        >
          {qText.prompt}
        </h1>
        <ul>
          {optionOrder(question).map((option, i) => (
            <li key={option.id} className="border-b border-border-subtle last:border-b-0">
              <button
                type="button"
                onClick={() => onChoose(option.id)}
                className="group grid w-full grid-cols-[1.75rem_1fr] items-baseline px-1 py-3.5 text-left font-display text-body sm:text-sub text-ink-800 leading-snug hover:text-accent focus-visible:outline-2 focus-visible:outline-accent transition-colors"
              >
                <span aria-hidden className="italic text-ink-500 group-hover:text-accent">
                  {'abcd'[i]})
                </span>
                {optionTexts[option.id]}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4">
        {skip}
        {intro && <p className="font-display italic text-caption text-ink-600">{text.preferenceHint}</p>}
      </div>
    </div>
  )
}

function QuizResult({
  result,
  offer,
  text,
  signedIn,
  saved,
  defaultName,
  onRestart,
  onAnswerSkipped,
  headingRef,
}: {
  result: StyleQuizResult
  offer: QuizBooks[StyleArchetype]
  text: QuizText
  signedIn: boolean
  saved: boolean
  defaultName: string
  onRestart: () => void
  onAnswerSkipped: () => void
  headingRef: React.RefObject<HTMLHeadingElement | null>
}) {
  const { locale } = useI18n()
  const [name, setName] = useState(defaultName)
  const style = result.archetype
  const archetype = text.archetypes[style]
  const card = styleCard(style, text, locale)
  const clean = cleanCardName(name)
  const winners = result.picks.filter((p) => p === style).length
  const tally = quizTally(result.picks.length, TOTAL)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-x-16 gap-y-10 items-start pt-2 sm:pt-4">
      <div>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display font-medium text-title sm:text-display leading-[1.04] tracking-[-0.015em] text-ink-900 outline-none text-balance"
        >
          {format(text.result.title, { name: archetype.name })}
        </h1>
        <p className="mt-3 font-display text-body sm:text-sub leading-[1.45] text-ink-700 max-w-[54ch]">{archetype.text}</p>
        {result.picks.length > 0 && !tally.provisional && (
          <p className="mt-2 font-display italic text-caption text-ink-600">
            {format(text.result.count, { count: winners, total: tally.answered, name: archetype.short })}
          </p>
        )}

        {tally.provisional && (
          <div role="note" className="mt-5 border-l-2 border-warning pl-4">
            <p className="font-display font-semibold text-body text-ink-900">{text.result.provisionalTitle}</p>
            <p className="mt-1 font-display text-caption text-ink-700">{plural(locale, tally.answered, text.result.provisional)}</p>
            <button type="button" onClick={onAnswerSkipped} className={buttonClasses({ variant: 'secondary', className: 'mt-3' })}>
              {plural(locale, tally.skipped, text.result.answerSkipped)}
            </button>
          </div>
        )}

        {offer && (
          <BookOffer
            className="mt-6 max-w-[620px]"
            book={offer.book}
            label={text.result.book.label}
            why={offer.reason === 'style' ? text.result.book.why[style] : text.result.book.inLanguage}
            href={offer.href}
            action={offer.playable ? text.result.book.play : text.result.book.open}
            free={text.result.book.free}
            guided={offer.playable}
            signedIn={signedIn}
          />
        )}

        <p className="mt-6 font-display italic text-caption text-ink-600 max-w-[60ch]">{text.result.fun}</p>
        <div className="mt-2 flex flex-col items-start sm:flex-row sm:items-center gap-x-4" aria-live="polite">
          <button type="button" onClick={onRestart} className={buttonClasses({ variant: 'ghost', size: 'sm', className: '-ml-3' })}>
            {text.result.retake}
          </button>
          {signedIn ? (
            saved && <p className="text-caption text-ink-600">{text.result.saved}</p>
          ) : (
            <Link href="/register" className={buttonClasses({ variant: 'ghost', size: 'sm', className: 'max-sm:-ml-3' })}>
              {text.result.guestSave}
            </Link>
          )}
        </div>
      </div>

      <section aria-label={text.result.cardTitle} className="mx-auto w-full max-w-[360px]">
        <StyleCard card={card} name={clean} labels={{ label: text.card.label, playsLike: text.card.playsLike }} />
        <ShareActions
          path={localizedPath(styleCardPath(style, clean), locale)}
          title={clean ? format(text.shared.title, { name: clean, champion: card.champion }) : format(text.shared.titleNoName, { name: card.title })}
          imageHref={localizedPath(styleCardImagePath(style, clean), locale)}
          fileName={`carta-de-estilo-${style.toLowerCase()}.png`}
          className="mt-5"
        />
        <label htmlFor="nome-na-carta" className="mt-4 block text-caption font-semibold text-ink-900">
          {text.result.nameLabel}
        </label>
        <input
          id="nome-na-carta"
          value={name}
          maxLength={24}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5 w-full h-11 px-3 rounded-[6px] border border-border-strong bg-surface-card text-body text-ink-900 focus-visible:outline-2 focus-visible:outline-accent"
          aria-describedby="nome-na-carta-nota"
        />
        <p id="nome-na-carta-nota" className="mt-1 text-caption text-ink-600">
          {text.result.nameHint}
        </p>
      </section>
    </div>
  )
}
