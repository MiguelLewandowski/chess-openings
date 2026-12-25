'use client'

import { useEffect, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { SparringReward } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import type { SparringColor } from '@/lib/sparring'
import { costlyMoves, keyMoments, type ExplainedMoment, type KeyMoment, type PositionAnalysis, type ReviewPly } from '@/lib/sparring-review'
import { answerOr } from '@/lib/server-action'
import type { StockfishEngine } from '@/lib/stockfish'
import { sanToLanguage } from '@/lib/notation-words'
import { reviewSparringGameAction, type SparringActionResult } from '@/app/actions/sparring.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Ply } from '@/lib/sparring'

// Each position is read at this depth: enough to see a hung piece or a short mate, quick
// enough (a fraction of a second) for a 40-move game to be reviewed in seconds.
const REVIEW_DEPTH = 11

// What a send that never reached the server is worth: the same as an API that did not answer.
export const NO_ANSWER: SparringActionResult = { status: 'error' }

export type ReviewState =
  | { stage: 'analyzing'; done: number; total: number }
  // `byPly`: the key moments by the ply of the costly move (the position after it), which is
  // how the move list numbers its moves. `bests`: the engine's move in each position.
  // `costly`: every costly move, of which `moments` are the worst with a name.
  | { stage: 'ready'; moments: ExplainedMoment[]; costly: KeyMoment[]; byPly: ReadonlyMap<number, ExplainedMoment>; plies: ReviewPly[]; bests: (string | null)[] }

// The end-of-game review: the engine reads every position of the game in the browser, and the
// three moves that lost the most become marks on the move list. `enabled` starts it.
export function useSparringReview({
  plies,
  player,
  getEngine,
  enabled,
}: {
  plies: Ply[]
  player: SparringColor
  // Asked for only once there is a game to read: the engine is downloaded then.
  getEngine: () => StockfishEngine
  enabled: boolean
}): ReviewState | null {
  // Kept with the game it belongs to, so a new game never shows the last one's review.
  const [state, setState] = useState<{ of: Ply[]; review: ReviewState } | null>(null)

  useEffect(() => {
    if (!enabled) return
    const engine = getEngine()
    let current = true
    const run = async () => {
      const analyses: PositionAnalysis[] = []
      for (let i = 0; i < plies.length; i++) {
        const result = await engine.analyzeWithMove(plies[i].fen, { depth: REVIEW_DEPTH })
        if (!current) return
        analyses.push({ evaluation: result?.evaluation ?? { kind: 'cp', cp: 0 }, bestMove: result?.bestMove ?? null })
        // A position takes a few milliseconds: a render for each would cost more than the reading.
        if (i % 8 === 7) setState({ of: plies, review: { stage: 'analyzing', done: i + 1, total: plies.length } })
      }
      const reviewPlies: ReviewPly[] = plies.slice(0, -1).map((ply, i) => ({ fen: ply.fen, uci: plies[i + 1].uci ?? '', san: plies[i + 1].san ?? '' }))
      const final = analyses[analyses.length - 1]
      const costly = costlyMoves(reviewPlies, analyses.slice(0, -1), final, player)
      const moments = keyMoments(costly)
      const byPly = new Map(moments.map((moment) => [moment.index + 1, moment]))
      setState({ of: plies, review: { stage: 'ready', moments, costly, byPly, plies: reviewPlies, bests: analyses.map((a) => a.bestMove) } })
    }
    run()
    return () => {
      current = false
      engine.cancel()
    }
  }, [enabled, plies, player, getEngine])

  if (!enabled) return null
  return state?.of === plies ? state.review : { stage: 'analyzing', done: 0, total: plies.length }
}

// The review's comment in the panel, for the move on the board: the kind of mistake, what was
// played and what was better, and "redo from this move". On any other move, how to read the
// marks (or that nothing cost much).
export function ReviewComment({ review, viewed, onRedo }: { review: ReviewState; viewed: number; onRedo: (index: number) => void }) {
  const { t, locale } = useI18n()
  const r = t.chess.sparring.review

  if (review.stage === 'analyzing') {
    return (
      <div className="flex flex-col gap-1.5" role="status">
        <p className="text-[17px] text-ink-700">{format(r.analyzing, { done: review.done, total: review.total })}</p>
        <div className="h-1.5 rounded-full bg-surface-sunken overflow-hidden" aria-hidden>
          <div className="h-full bg-act transition-[width] duration-200" style={{ width: `${(100 * review.done) / Math.max(1, review.total)}%` }} />
        </div>
      </div>
    )
  }

  const moment = review.byPly.get(viewed)
  if (!moment) {
    return <p className="text-[17px] text-ink-700">{review.moments.length > 0 ? t.chess.sparring.game.marked : r.none}</p>
  }

  const piece = moment.mistake.piece ? r.pieces[moment.mistake.piece] : ''
  const best = sanToLanguage(moment.best, locale)
  return (
    <div className="flex flex-col gap-1" aria-live="polite">
      <p className="text-[17px] font-semibold text-danger-strong">{r.kinds[moment.mistake.kind]}</p>
      <p className="text-[17px] text-ink-900">{format(r.played, { played: sanToLanguage(moment.played, locale), best })}</p>
      <p className="text-[16px] text-ink-600">{format(r.details[moment.mistake.kind], { best, piece })}</p>
      <Button variant="secondary" size="md" onClick={() => onRedo(moment.index)} className="self-start mt-1">
        <RotateCcw className="w-4 h-4" aria-hidden />
        {r.redo}
      </Button>
    </div>
  )
}

// "Finish the review", which counts the day of study. A review of a game the API never got (its
// first send failed) sends the game first, then the review again. No answer, or a second
// refusal, is said as such: never "done".
export function ReviewFinish({ gameId, resendGame, onDone }: { gameId: string; resendGame: () => Promise<SparringActionResult>; onDone: () => void }) {
  const { t } = useI18n()
  const [reward, setReward] = useState<SparringReward | 'failed' | 'sending' | null>(null)

  const finish = async () => {
    setReward('sending')
    let result = await answerOr(reviewSparringGameAction(gameId), NO_ANSWER)
    if (result.status === 'not-found' && (await resendGame()).status === 'ok') result = await answerOr(reviewSparringGameAction(gameId), NO_ANSWER)
    if (result.status !== 'ok') {
      setReward('failed')
      return
    }
    setReward(result.reward)
    onDone()
  }

  if (reward === null || reward === 'sending') {
    return (
      <Button variant="primary" size="md" onClick={finish} disabled={reward === 'sending'} className="w-full">
        {t.chess.sparring.review.finish}
      </Button>
    )
  }
  if (reward === 'failed') {
    return (
      <div className="flex flex-col gap-2">
        <SparringRewardNote reward="failed" kind="review" />
        <Button variant="secondary" size="md" onClick={finish} className="w-full">
          {t.chess.sparring.reward.retry}
        </Button>
      </div>
    )
  }
  return <SparringRewardNote reward={reward} kind="review" />
}

// The board's arrows for a key moment: the move played (red) and the better one (green), drawn
// on the position before the move.
export function useMomentArrows(review: ReviewState | null, viewed: number): { index: number; played: string; best: string } | null {
  return useMemo(() => {
    if (!review || review.stage !== 'ready') return null
    const moment = review.byPly.get(viewed)
    if (!moment) return null
    const played = review.plies[moment.index].uci
    return { index: moment.index, played, best: review.bests[moment.index] ?? played }
  }, [review, viewed])
}

// Whether a finished game (or review) was kept, in one line; `null` while it is being sent.
// "failed": the API did not answer, so nothing is claimed, and `onRetry` offers to send it again.
export function SparringRewardNote({ reward, kind, onRetry }: { reward: SparringReward | 'failed' | null; kind: 'game' | 'review'; onRetry?: () => Promise<unknown> }) {
  const { t } = useI18n()
  const m = t.chess.sparring.reward
  const [sending, setSending] = useState(false)
  if (reward === null) return null
  const text =
    reward === 'failed'
      ? kind === 'game' ? m.offline : m.reviewFailed
      : reward.reason === 'already-reviewed' ? m.reviewAlready : kind === 'review' ? m.reviewDone : null
  if (!text) return null
  const note = <p role="status" className="text-[17px] text-ink-600">{text}</p>
  if (reward !== 'failed' || !onRetry) return note

  const retry = async () => {
    setSending(true)
    await onRetry()
    setSending(false)
  }
  return (
    <div className="flex flex-col items-start gap-2">
      {note}
      <Button variant="secondary" size="md" onClick={retry} disabled={sending}>
        {m.retry}
      </Button>
    </div>
  )
}
