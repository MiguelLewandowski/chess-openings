'use client'

import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { MIN_STUDENT_MOVES_FOR_XP, SPARRING_DAILY_LIMIT, type SparringReward } from '@chess-openings/domain'
import { Button } from '@/components/ui'
import { cn } from '@/lib/cn'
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

export interface ReviewFocus {
  index: number
  played: string
  best: string
}

type State = { stage: 'analyzing'; done: number; total: number } | { stage: 'ready'; moments: KeyMoment[]; plies: ReviewPly[]; bests: (string | null)[] }

// The end-of-game review: the engine reads every position of the game in the browser, and the
// three moves that lost the most are shown with the better move and the kind of mistake.
// Picking a moment shows it on the board; "redo" restarts the game right before it.
export default function SparringReview({
  plies,
  player,
  getEngine,
  gameId,
  resendGame,
  onFocus,
  onRedo,
}: {
  plies: Ply[]
  player: SparringColor
  getEngine: () => StockfishEngine | null
  gameId: string
  // Sends the game again, for a review whose game the API never received.
  resendGame: () => Promise<SparringActionResult>
  onFocus: (focus: ReviewFocus | null) => void
  onRedo: (index: number) => void
}) {
  const { t, locale } = useI18n()
  const r = t.chess.sparring.review
  const [state, setState] = useState<State>({ stage: 'analyzing', done: 0, total: plies.length })
  const [selected, setSelected] = useState<number | null>(null)
  const [reward, setReward] = useState<SparringReward | 'failed' | 'sending' | null>(null)

  useEffect(() => {
    const engine = getEngine()
    if (!engine) return
    let current = true
    const run = async () => {
      const analyses: PositionAnalysis[] = []
      for (let i = 0; i < plies.length; i++) {
        const result = await engine.analyzeWithMove(plies[i].fen, { depth: REVIEW_DEPTH })
        if (!current) return
        analyses.push({ evaluation: result?.evaluation ?? { kind: 'cp', cp: 0 }, bestMove: result?.bestMove ?? null })
        setState({ stage: 'analyzing', done: i + 1, total: plies.length })
      }
      const reviewPlies: ReviewPly[] = plies.slice(0, -1).map((ply, i) => ({ fen: ply.fen, uci: plies[i + 1].uci ?? '', san: plies[i + 1].san ?? '' }))
      const final = analyses[analyses.length - 1]
      const moments = keyMoments(reviewPlies, analyses.slice(0, -1), final, player)
      setState({ stage: 'ready', moments, plies: reviewPlies, bests: analyses.map((a) => a.bestMove) })
    }
    run()
    return () => {
      current = false
      engine.cancel()
      onFocus(null)
    }
  }, [plies, player, getEngine, onFocus])

  const choose = (moment: KeyMoment) => {
    if (state.stage !== 'ready') return
    setSelected(moment.index)
    onFocus({ index: moment.index, played: state.plies[moment.index].uci, best: state.bests[moment.index] ?? state.plies[moment.index].uci })
  }

  // A review of a game the API never got (its first send failed) sends the game first, then
  // the review again. No answer, or a second refusal, is said as such: never "done" without XP.
  const finish = async () => {
    setReward('sending')
    let result = await reviewSparringGameAction(gameId)
    if (result.status === 'not-found' && (await resendGame()).status === 'ok') result = await reviewSparringGameAction(gameId)
    if (result.status !== 'ok') {
      setReward('failed')
      return
    }
    setReward(result.reward)
    onFocus(null)
    setSelected(null)
  }

  if (state.stage === 'analyzing') {
    return (
      <div className="flex flex-col gap-2" role="status">
        <p className="font-display font-semibold text-[20px] text-ink-900">{r.title}</p>
        <p className="text-[17px] text-ink-700">{format(r.analyzing, { done: state.done, total: state.total })}</p>
        <div className="h-2 rounded-full bg-surface-sunken overflow-hidden" aria-hidden>
          <div className="h-full bg-act transition-[width] duration-200" style={{ width: `${(100 * state.done) / Math.max(1, state.total)}%` }} />
        </div>
      </div>
    )
  }

  return (
    <section aria-labelledby="sparring-review-title" className="flex flex-col gap-3">
      <h2 id="sparring-review-title" className="font-display font-semibold text-[20px] text-ink-900">
        {r.title}
      </h2>
      <p className="text-[17px] text-ink-700">{state.moments.length > 0 ? r.intro : r.none}</p>
      <ol className="flex flex-col gap-3">
        {state.moments.map((moment) => {
          const piece = moment.mistake.piece ? r.pieces[moment.mistake.piece] : ''
          const best = sanToLanguage(moment.best, locale)
          return (
            <li key={moment.index}>
              <div className={cn('rounded-[8px] p-4 flex flex-col gap-2 shadow-[inset_0_0_0_1px_var(--color-border-subtle)]', selected === moment.index && 'shadow-[inset_0_0_0_2px_var(--color-act)] bg-surface-raised')}>
                <button type="button" onClick={() => choose(moment)} aria-pressed={selected === moment.index} className="text-left flex flex-col gap-1 cursor-pointer">
                  <span className="text-[17px] font-semibold text-ink-500">{format(r.moment, { number: moment.moveNumber })}</span>
                  <span className="font-display font-semibold text-[20px] text-ink-900">{r.kinds[moment.mistake.kind]}</span>
                  <span className="text-[17px] text-ink-900">{format(r.played, { played: sanToLanguage(moment.played, locale), best })}</span>
                  <span className="text-[17px] text-ink-700">{format(r.details[moment.mistake.kind], { best, piece })}</span>
                  <span className="text-[17px] text-ink-500">{format(r.lost, { points: moment.drop })}</span>
                </button>
                <Button variant="secondary" size="md" onClick={() => onRedo(moment.index)} className="self-start">
                  <RotateCcw className="w-4 h-4" aria-hidden />
                  {r.redo}
                </Button>
              </div>
            </li>
          )
        })}
      </ol>
      {reward === null || reward === 'sending' ? (
        <Button variant="primary" size="lg" onClick={finish} disabled={reward === 'sending'}>
          {r.finish}
        </Button>
      ) : reward === 'failed' ? (
        <div className="flex flex-col gap-2">
          <SparringRewardNote reward="failed" kind="review" />
          <Button variant="secondary" size="lg" onClick={finish}>
            {t.chess.sparring.reward.retry}
          </Button>
        </div>
      ) : (
        <SparringRewardNote reward={reward} kind="review" />
      )}
    </section>
  )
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
