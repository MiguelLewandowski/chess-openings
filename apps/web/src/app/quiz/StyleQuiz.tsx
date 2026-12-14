'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ARCHETYPE_CHAMPION,
  OPENING_STYLE_NAMES,
  STYLE_ARCHETYPES,
  STYLE_QUIZ,
  optionOrder,
  revealAnswer,
  scoreStyleQuiz,
  type BoardQuestion,
  type PreferenceQuestion,
  type StyleQuizResult,
} from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import type { Messages } from '@/i18n/messages'
import { buttonClasses } from '@/components/ui'
import { StyleCard } from '@/components/chess/StyleCard'
import { saveUserArchetype } from '@/app/actions/auth.actions'
import { ShareActions } from '@/app/diagnostico/ShareActions'
import { cleanCardName, quizMove, styleCard, styleCardImagePath, styleCardPath } from '@/lib/style-card'
import { formatMoves, useNotationStyle } from '@/lib/notation-preference'
import { cn } from '@/lib/cn'
import { firstSkipped, nextQuestion, quizTally } from '@/lib/style-quiz-flow'
import { QuizBoard } from './QuizBoard'

type QuizText = Messages['quiz']
type BoardText = QuizText['questions'][BoardId]
type PreferenceText = QuizText['questions']['showOff']
type BoardId = 'karpov1990' | 'petrosian1979' | 'kasparov2003' | 'carlsen2010'

// The same key the catalog's header reads to show the student's style (UserProfile).
const STORAGE_KEY = 'chess_style_archetype'
const TOTAL = STYLE_QUIZ.length
const QUESTION_IDS = STYLE_QUIZ.map((q) => q.id)

export function StyleQuiz({ signedIn, defaultName }: { signedIn: boolean; defaultName: string }) {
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
    return <QuizResult result={result} text={text} signedIn={signedIn} saved={saved} defaultName={defaultName} onRestart={restart} onAnswerSkipped={answerSkipped} headingRef={headingRef} />
  }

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
        />
      ) : (
        <PreferenceStep
          key={question.id}
          question={question}
          qText={text.questions[question.id as 'showOff'] as PreferenceText}
          text={text}
          onChoose={choose}
          headingRef={headingRef}
        />
      )}
      {!revealed && (
        <button type="button" onClick={() => advance(answers)} className="mt-6 text-[14px] font-display italic text-ink-500 underline underline-offset-4 hover:text-ink-900">
          {text.skip}
        </button>
      )}
    </div>
  )
}

function Progress({ n, text }: { n: number; text: QuizText }) {
  const value = Math.round(((n - 1) / TOTAL) * 100)
  return (
    <div className="flex items-center justify-end gap-4 mb-6 sm:mb-8">
      <span className="font-display italic text-[16px] text-ink-600">{format(text.progress, { n, total: TOTAL })}</span>
      <div
        role="progressbar"
        aria-label={text.progressLabel}
        aria-valuemin={1}
        aria-valuemax={TOTAL}
        aria-valuenow={n}
        className="h-0.5 w-24 sm:w-40 bg-border-default"
      >
        <div className="h-full bg-ink-900 transition-[width] duration-300" style={{ width: `${value}%` }} />
      </div>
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

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 md:gap-12 items-start">
      <div className="md:order-2">
        <p className="font-display text-[17px] sm:text-[19px] text-ink-600 leading-snug">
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
          className="font-display font-medium text-[34px] sm:text-[46px] lg:text-[54px] leading-[1.04] tracking-[-0.015em] text-ink-900 mt-3 outline-none text-balance"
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

      <div className="md:order-1 md:row-span-2 w-full max-w-[560px] mx-auto md:mx-0">
        <QuizBoard
          fen={question.fen}
          orientation={question.sideToMove === 'w' ? 'white' : 'black'}
          options={arrows}
          chosen={chosenOption ? { from: chosenOption.from, to: chosenOption.to } : null}
          master={chosenOption && masterOption ? { from: masterOption.from, to: masterOption.to } : null}
          label={format(text.boardLabel, { credit: qText.short, side })}
          onMove={onMove}
        />
        {!revealed && <p className="mt-3 font-display italic text-[15px] text-ink-500">{text.boardHint}</p>}
      </div>

      <div className="md:order-3 md:col-start-2">
        <ul className="border-t border-border-default">
          {options.map((option) => {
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
                    'w-full grid grid-cols-[88px_1fr] sm:grid-cols-[112px_1fr] gap-3 items-baseline text-left px-3 py-4 transition-colors',
                    'hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default disabled:hover:bg-transparent',
                    isChosen && 'bg-accent-subtle border-l-[3px] border-accent disabled:hover:bg-accent-subtle',
                  )}
                >
                  <span className={cn('font-display font-semibold text-[22px] sm:text-[26px]', isChosen ? 'text-accent' : 'text-ink-900')}>
                    {quizMove(question, option.san, locale)}
                  </span>
                  <span className="text-[16px] sm:text-[17px] font-display text-ink-700 leading-snug">
                    {optionNotes[option.id]}
                    {(isMaster || isChosen) && (
                      <span className="block font-display italic text-[14px] text-ink-500 mt-0.5">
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

        {reveal && (
          <div className="mt-6">
            <p className="border-l border-border-strong pl-4 font-display text-[18px] sm:text-[19px] leading-relaxed text-ink-700 max-w-[46ch]">
              {formatMoves(qText.note, notation, locale)}
              {reveal.bothPlayable && <> {text.bothPlayable}</>}
            </p>
            <button type="button" onClick={onNext} className={buttonClasses({ size: 'lg', className: 'mt-6' })}>
              {last ? text.seeResult : text.next}
            </button>
          </div>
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
  text,
  onChoose,
  headingRef,
}: {
  question: PreferenceQuestion
  qText: PreferenceText
  text: QuizText
  onChoose: (id: string) => void
  headingRef: React.RefObject<HTMLHeadingElement | null>
}) {
  const optionTexts = qText.options as Record<string, string>
  return (
    <div className="max-w-[720px]">
      <p className="font-display italic text-[17px] sm:text-[19px] text-ink-600">{text.preferenceKicker}</p>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="font-display font-medium text-[32px] sm:text-[44px] lg:text-[50px] leading-[1.06] tracking-[-0.015em] text-ink-900 mt-3 outline-none text-balance"
      >
        {qText.prompt}
      </h1>
      <ul className="mt-8 border-t border-border-default">
        {optionOrder(question).map((option) => (
          <li key={option.id} className="border-b border-border-default">
            <button
              type="button"
              onClick={() => onChoose(option.id)}
              className="w-full text-left px-3 py-4 font-display text-[19px] sm:text-[21px] text-ink-800 leading-snug hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-accent transition-colors"
            >
              {optionTexts[option.id]}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-4 font-display italic text-[15px] text-ink-500">{text.preferenceHint}</p>
    </div>
  )
}

function QuizResult({
  result,
  text,
  signedIn,
  saved,
  defaultName,
  onRestart,
  onAnswerSkipped,
  headingRef,
}: {
  result: StyleQuizResult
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
  const others = STYLE_ARCHETYPES.filter((s) => s !== style)
    .map((s) => ({ s, n: result.picks.filter((p) => p === s).length }))
    .filter((o) => o.n > 0)
    .sort((a, b) => b.n - a.n)
  const pathName = OPENING_STYLE_NAMES[locale][result.path]
  const [pathBefore, pathAfter = ''] = text.result.pathLead.split('{path}')

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-10 lg:gap-16 items-start">
      <div>
        <p className="diag-who text-[18px] sm:text-[20px]">
          {clean && (
            <>
              <b>{clean}</b>,{' '}
            </>
          )}
          {plural(locale, tally.answered, text.result.kicker)}
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display font-medium text-[40px] sm:text-[56px] lg:text-[64px] leading-[1.02] tracking-[-0.015em] text-ink-900 mt-2 outline-none text-balance"
        >
          {format(text.result.title, { name: archetype.name, champion: ARCHETYPE_CHAMPION[style].split(' ').slice(-1)[0] })}
        </h1>
        <p className="mt-5 font-display text-[19px] sm:text-[21px] leading-[1.5] text-ink-700 max-w-[46ch]">{archetype.text}</p>
        <p className="mt-4 font-display text-[16px] text-ink-600">
          <b className="font-semibold text-ink-900">{ARCHETYPE_CHAMPION[style]}</b>, {archetype.reign}.
        </p>

        {result.picks.length > 0 && (
          <div className="mt-8">
            <p className="font-display font-semibold text-[24px] text-accent">
              {format(text.result.count, { count: winners, total: tally.answered, name: archetype.short })}
            </p>
            <div className="mt-2 flex gap-1" aria-hidden>
              {result.picks.map((p, i) => (
                <span key={i} className={cn('h-5 flex-1 max-w-16', p === style ? 'bg-accent' : 'bg-border-strong')} />
              ))}
            </div>
            <p className="mt-2 flex flex-wrap justify-between gap-x-4 font-display text-[15px] text-ink-600">
              <i>{text.result.eachMark}</i>
              {others.length > 0 && (
                <span>{format(text.result.others, { list: others.map((o) => `${text.archetypes[o.s].short} ${o.n}`).join(', ') })}</span>
              )}
            </p>
          </div>
        )}

        {tally.provisional && (
          <div role="note" className="mt-6 border-l-2 border-warning pl-4">
            <p className="font-display font-semibold text-[18px] text-ink-900">{text.result.provisionalTitle}</p>
            <p className="mt-1 font-display text-[16px] text-ink-700">{plural(locale, tally.answered, text.result.provisional)}</p>
            <button
              type="button"
              onClick={onAnswerSkipped}
              className={buttonClasses({ variant: 'secondary', className: 'mt-3' })}
            >
              {plural(locale, tally.skipped, text.result.answerSkipped)}
            </button>
          </div>
        )}

        <div className="mt-8 py-6 border-y border-border-default flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8 justify-between">
          <p className="font-display text-[18px] leading-snug text-ink-700 max-w-[34ch]">
            {pathBefore}
            <b className="font-semibold text-accent">{pathName}</b>
            {pathAfter} {text.result.pathWhy[result.path]}
          </p>
          <Link href="/openings" className={buttonClasses({ size: 'lg', className: 'shrink-0' })}>
            {text.result.pathButton}
          </Link>
        </div>

        <div className="mt-6">
          <label htmlFor="nome-na-carta" className="block text-[14px] font-semibold text-ink-900">
            {text.result.nameLabel}
          </label>
          <input
            id="nome-na-carta"
            value={name}
            maxLength={24}
            onChange={(e) => setName(e.target.value)}
            className="mt-1.5 w-full max-w-xs h-11 px-3 rounded-[8px] border border-border-default bg-surface-card text-[16px] text-ink-900 focus-visible:outline-2 focus-visible:outline-accent"
            aria-describedby="nome-na-carta-nota"
          />
          <p id="nome-na-carta-nota" className="mt-1 text-[13px] text-ink-500">
            {text.result.nameHint}
          </p>
        </div>

        <div className="mt-5">
          <ShareActions path={styleCardPath(style, clean)} imageHref={styleCardImagePath(style, clean)} fileName={`carta-de-estilo-${style.toLowerCase()}.png`} />
          <button type="button" onClick={onRestart} className={buttonClasses({ variant: 'ghost', size: 'lg', className: 'mt-1 -ml-3' })}>
            {text.result.retake}
          </button>
        </div>

        <p className="mt-4 text-[14px] text-ink-600" aria-live="polite">
          {signedIn ? (saved ? text.result.saved : null) : (
            <Link href="/register" className="text-accent font-semibold hover:underline underline-offset-4">
              {text.result.guestSave}
            </Link>
          )}
        </p>
        <p className="mt-6 font-display italic text-[16px] text-ink-500 max-w-[52ch]">{text.result.fun}</p>
      </div>

      <div className="flex justify-center lg:justify-end">
        <StyleCard card={card} name={clean} labels={{ label: text.card.label, playsLike: text.card.playsLike }} />
      </div>
    </div>
  )
}
