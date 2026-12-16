'use client'

import { MIN_STUDENT_MOVES_FOR_XP, SPARRING_DAILY_LIMIT, type SparringReward } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format } from '@/i18n/format'

// What a finished game (or review) earned, in one or two lines. Nothing while it is being sent.
export function SparringRewardNote({ reward, kind }: { reward: SparringReward | 'offline' | null; kind: 'game' | 'review' }) {
  const { t } = useI18n()
  const m = t.chess.sparring
  if (reward === null) return null
  if (reward === 'offline') {
    return <p className="text-[17px] text-ink-600">{kind === 'game' ? m.reward.offline : m.review.finished}</p>
  }

  const text = (() => {
    if (kind === 'review') {
      if (reward.counted) return format(m.reward.reviewCounted, { xp: reward.xpEarned })
      return reward.reason === 'daily-limit' ? format(m.reward.reviewLimit, { limit: SPARRING_DAILY_LIMIT }) : m.review.finished
    }
    if (reward.counted) return format(m.reward.counted, { xp: reward.xpEarned })
    if (reward.reason === 'too-short') return format(m.reward.tooShort, { moves: MIN_STUDENT_MOVES_FOR_XP })
    if (reward.reason === 'daily-limit') return format(m.reward.dailyLimit, { limit: SPARRING_DAILY_LIMIT })
    return null
  })()

  return (
    <div role="status" className="flex flex-col gap-1">
      {text && <p className={reward.counted ? 'text-[17px] font-semibold text-reward-strong' : 'text-[17px] text-ink-600'}>{text}</p>}
      {reward.newAchievements.map((key) => (
        <p key={key} className="text-[17px] font-semibold text-ink-900">
          {format(m.reward.achievement, { name: t.habit.achievements.items[key].name })}
        </p>
      ))}
    </div>
  )
}
