'use client'

import { useEffect, useMemo, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { MIN_STUDENT_MOVES_FOR_XP, SPARRING_DAILY_LIMIT, type SparringReward } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import type { SparringColor } from '@/lib/sparring'
import { keyMoments, type KeyMoment, type PositionAnalysis, type ReviewPly } from '@/lib/sparring-review'
import type { StockfishEngine } from '@/lib/stockfish'
import { sanToLanguage } from '@/lib/notation-words'
import { reviewSparringGameAction, type SparringActionResult } from '@/app/actions/sparring.actions'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'
import type { Ply } from '@/lib/sparring'

// Each position is read at this depth: enough to see a hung piece or a short mate, quick
// enough (a fraction of a second) for a 40-move game to be reviewed in seconds.
const REVIEW_DEPTH = 11

export type ReviewState =
  | { stage: 'analyzing'; done: number; total: number }
  // `byPly`: the key moments by the ply of the costly move (the position after it), which is
  // how the move list numbers its moves. `bests`: the engine's move in each position.
  | { stage: 'ready'; moments: KeyMoment[]; byPly: ReadonlyMap<number, KeyMoment>; plies: ReviewPly[]; bests: (string | null)[] }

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
  getEngine: () => StockfishEngine | null
  enabled: boolean
}): ReviewState | null {
  // Kept with the game it belongs to, so a new game never shows the last one's review.
  const [state, setState] = useState<{ of: Ply[]; review: ReviewState } | null>(null)

  useEffect(() => {
    const engine = getEngine()
    if (!enabled || !engine) return
    let current = true
    const run = async () => {
      const analyses: PositionAnalysis[] = []
      for (let i = 0; i < plies.length; i++) {
        const result = await engine.analyzeWithMove(plies[i].fen, { depth: REVIEW_DEPTH })
        if (!current) return
        analyses.push({ evaluation: result?.evaluation ?? { kind: 'cp', cp: 0 }, bestMove: result?.bestMove ?? null })
        setState({ of: plies, review: { stage: 'analyzing', done: i + 1, total: plies.length } })
      }
      const reviewPlies: ReviewPly[] = plies.slice(0, -1).map((ply, i) => ({ fen: ply.fen, uci: plies[i + 1].uci ?? '', san: plies[i + 1].san ?? '' }))
      const final = analyses[analyses.length - 1]
      const moments = keyMoments(reviewPlies, analyses.slice(0, -1), final, player)
      const byPly = new Map(moments.map((moment) => [moment.index + 1, moment]))
      setState({ of: plies, review: { stage: 'ready', moments, byPly, plies: reviewPlies, bests: analyses.map((a) => a.bestMove) } })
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

// "Finish the review", which is what earns its XP. A review of a game the API never got (its
// first send failed) sends the game first, then the review again. No answer, or a second
// refusal, is said as such: never "done" without XP.
export function ReviewFinish({ gameId, resendGame, onDone }: { gameId: string; resendGame: () => Promise<SparringActionResult>; onDone: () => void }) {
  const { t } = useI18n()
  const [reward, setReward] = useState<SparringReward | 'failed' | 'sending' | null>(null)

  const finish = async () => {
    setReward('sending')
    let result = await reviewSparringGameAction(gameId)
    if (result.status === 'not-found' && (await resendGame()).status === 'ok') result = await reviewSparringGameAction(gameId)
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

// What a finished game (or review) earned, in one or two lines; `null` while it is being sent.
// "failed": the API did not answer, so nothing is claimed (the review offers to try again).
export function SparringRewardNote({ reward, kind }: { reward: SparringReward | 'failed' | null; kind: 'game' | 'review' }) {
  const { t } = useI18n()
  const m = t.chess.sparring.reward
  if (reward === null) return null
  if (reward === 'failed') {
    return (
      <p role="status" className="text-[17px] text-ink-600">
        {kind === 'game' ? m.offline : m.reviewFailed}
      </p>
    )
  }

  const text = (() => {
    if (reward.counted) return format(kind === 'game' ? m.counted : m.reviewCounted, { xp: reward.xpEarned })
    switch (reward.reason) {
      case 'too-short':
        return format(kind === 'game' ? m.tooShort : m.reviewTooShort, { moves: MIN_STUDENT_MOVES_FOR_XP })
      case 'unknown-start':
        return kind === 'game' ? m.unknownStart : m.reviewUnknownStart
      case 'daily-limit':
        return format(kind === 'game' ? m.dailyLimit : m.reviewLimit, { limit: SPARRING_DAILY_LIMIT })
      case 'already-reviewed':
        return m.reviewAlready
      default:
        return null
    }
  })()

  return (
    <div role="status" className="flex flex-col gap-1">
      {text && <p className={reward.counted ? 'text-[17px] font-semibold text-reward-strong' : 'text-[17px] text-ink-600'}>{text}</p>}
      {reward.newAchievements.map((key) => (
        <p key={key} className="text-[17px] font-semibold text-ink-900">
          {format(m.achievement, { name: t.habit.achievements.items[key].name })}
        </p>
      ))}
    </div>
  )
}
