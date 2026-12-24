import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { REMINDER_TIME_ZONE, type UserProfile } from '@chess-openings/domain'
import { StyleCard } from '@/components/chess/StyleCard'
import { isStyleArchetype } from '@/lib/archetypes'
import { styleCard } from '@/lib/style-card'
import { format, formatDate, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

// What the profile keeps but does not show: every mark with its day, the points that were counted
// and the style card. Nothing here on the first day.
export function Everything({ profile, name, locale, t }: { profile: UserProfile; name: string; locale: Locale; t: Messages }) {
  const { achievements, xp, lessonsCompleted, totalLessons, styleArchetype } = profile
  if (achievements.length === 0 && xp === 0 && !styleArchetype) return null
  const words = t.profile.all
  const items = t.habit.achievements.items
  return (
    <details className="group/all nb-clear mt-9">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-body font-semibold leading-9 text-ink-900">
        {words.title}
        <ChevronDown aria-hidden className="h-4 w-4 text-ink-500 transition-transform group-open/all:rotate-180" />
      </summary>
      <div className="grid gap-x-12 gap-y-9 md:grid-cols-2">
        <div>
          <ul>
            {achievements.map(({ key, unlockedAt }) => (
              <li key={key} title={items[key].detail} className="flex items-baseline justify-between gap-3 text-body leading-9">
                <span className="min-w-0 truncate text-ink-900">{items[key].name}</span>
                <span className="shrink-0 text-ink-600">{formatDate(locale, unlockedAt, { day: 'numeric', month: 'short', year: 'numeric', timeZone: REMINDER_TIME_ZONE })}</span>
              </li>
            ))}
          </ul>
          <p className="nb-ink text-[18px] leading-9">
            {format(words.lessons, { done: formatNumber(locale, lessonsCompleted), total: formatNumber(locale, totalLessons) })}
          </p>
          <p className="nb-ink text-[18px] leading-9">{format(words.xp, { xp: formatNumber(locale, xp) })}</p>
        </div>
        <Style styleArchetype={styleArchetype} name={name} t={t.quiz} locale={locale} />
      </div>
    </details>
  )
}

function Style({ styleArchetype, name, t, locale }: { styleArchetype: string | null; name: string; t: Messages['quiz']; locale: Locale }) {
  if (!isStyleArchetype(styleArchetype)) {
    return (
      <div className="text-body leading-9">
        <p className="text-ink-700">{t.profile.invite}</p>
        <Link href="/quiz" className="link-pen">{t.profile.inviteLink}</Link>
      </div>
    )
  }
  const card = styleCard(styleArchetype, t, locale)
  return (
    <div className="flex items-start gap-5 text-body leading-9">
      <StyleCard card={card} name={name} compact labels={{ label: t.card.label, playsLike: t.card.playsLike }} className="shrink-0" />
      <div className="min-w-0">
        <p className="font-display text-[20px] font-semibold text-ink-900">{card.title}</p>
        <p className="text-ink-700">{t.card.playsLike} {card.champion.split(' ').slice(-1)[0]}</p>
        <Link href="/quiz" className="link-pen">{t.profile.retake}</Link>
      </div>
    </div>
  )
}
