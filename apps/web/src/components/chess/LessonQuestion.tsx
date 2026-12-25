'use client'

import { useNarration } from '@/hooks/useNarration'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import { coachComment, coachLine } from '@/lib/coach-message'
import { coachVoice } from '@/lib/coach-voice'
import { findNode, firstChild } from '@/lib/lesson-steps'
import { questionText } from '@/lib/question-text'
import { useGameStore } from '@/store/GameStore'
import { Answers, type useAnswering } from './Answering'
import { GlossaryText } from './GlossaryText'
import { useMoveLabel } from '@/hooks/useMoveLabel'

// More than this in the slip and its letters are one size smaller.
const LONG = 170

// What the slip of paper asks about the position on the board: the author's card, or how to answer the
// move that came. `reasons`: what the theory says of each move, for the training, whose line has no words.
export function useQuestion(reasons?: Readonly<Record<string, string>>) {
  const { t } = useI18n()
  const label = useMoveLabel()
  const { exerciseMoves, currentNodeId, startNodeId, questions, card, intro } = useGameStore()
  const next = firstChild(exerciseMoves, currentNodeId)
  const reply = findNode(exerciseMoves, currentNodeId)
  // A card opened by itself asks its own question first; the moves after it have none.
  const alone = card && currentNodeId === startNodeId
  const said = reply ? (coachComment(reply) ?? reasons?.[reply.fen]) : intro
  const text = questionText({
    card: alone ? intro : ((next && questions[next.fen]) ?? null),
    reply: said ? coachVoice(said).said : null,
    answer: next?.san ?? '',
    alone,
  })
  const context = useNarration(coachLine.text(text.context))
  const written = useNarration(coachLine.text(text.question ?? ''))
  const question = written.text || (reply ? format(t.play.ask.answerTo, { move: label(reply) }) : t.play.ask.start)
  return { context, question, language: written.language }
}

export function QuestionSlip({ question: { context, question, language }, answers }: { question: ReturnType<typeof useQuestion>; answers: ReturnType<typeof useAnswering>['answers'] }) {
  return (
    <>
      <div className="ls-card ls-enter" data-long={context.text.length + question.length > LONG || undefined} data-talking={answers.length > 0 || undefined}>
        {context.text && (
          <p className="ls-context">
            <GlossaryText text={context.text} language={context.language} />
          </p>
        )}
        <h2 className="ls-question">
          <GlossaryText text={question} language={language} />
        </h2>
      </div>
      <Answers answers={answers} />
    </>
  )
}

// The same, for a screen reader: the question once, then each answer.
export function useSpokenQuestion({ context, question }: ReturnType<typeof useQuestion>, { answers, turn }: ReturnType<typeof useAnswering>): string {
  const { yourTurn } = useI18n().t.play.recall
  const spoken = answers.length > 0 ? answers.map((answer) => answer.text) : [context.text, question]
  return [...spoken, turn && yourTurn].filter(Boolean).join(' ')
}
