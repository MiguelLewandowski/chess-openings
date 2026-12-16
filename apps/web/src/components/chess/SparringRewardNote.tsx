'use client'

import { MIN_STUDENT_MOVES_FOR_XP, SPARRING_DAILY_LIMIT, type SparringReward } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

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
