import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { CRAFTS, craftProgress, xpToReachLevel, type UserProfile } from '@chess-openings/domain'
import { AchievementMedal } from '@/components/habit/Achievement'
import { Ruler } from '@/components/ui'
import { apiClient } from '@/lib/api-client'
import { getSession } from '@/lib/session'
import { loginPathFor } from '@/lib/safe-next-path'
import { getI18n } from '@/i18n/server'
import { format, formatDate, formatNumber } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type H = Messages['habit']

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.habit.page.title }
}

// The milestones page: the craft the student has reached (the levels have the names of the
// crafts of a book, from Aprendiz to Mestre), the medals earned and the three closest to come.
export default async function AchievementsPage() {
  const session = await getSession()
  if (!session) redirect(loginPathFor('/conquistas'))
  const { t: messages, locale } = await getI18n()
  const h = messages.habit
  const profile = await apiClient.progress.profile(session.apiToken)

  return (
    <div className="flex-1 px-4 py-7 sm:px-8 sm:py-10">
      <div className="mx-auto grid max-w-[760px] gap-8">
        <header>
          <h1 className="font-display text-display font-semibold text-ink-900">{h.page.title}</h1>
          <p className="mt-1 font-sans text-caption text-ink-700">{format(h.page.xpTotal, { xp: formatNumber(locale, profile.xp) })}</p>
        </header>
        <CraftSection profile={profile} locale={locale} h={h} />
        <EarnedSection profile={profile} locale={locale} h={h} />
        <OnTheWay profile={profile} locale={locale} h={h} />
      </div>
    </div>
  )
}

// The five crafts on a line, the current one marked, and how far the next one is.
function CraftSection({ profile, locale, h }: { profile: UserProfile; locale: Locale; h: H }) {
  const craft = craftProgress(profile.xp)
  const names = h.crafts.names
  return (
    <section aria-labelledby="oficio" className="sheet-live p-6 sm:p-8">
      <h2 id="oficio" className="font-display text-sub font-semibold text-ink-900">
        {format(h.result.craftLevel, { craft: names[craft.craft], level: formatNumber(locale, profile.level.level) })}
      </h2>
      {craft.next && craft.xpNext !== null ? (
        <Ruler
          className="mt-3 max-w-[460px]"
          gain
          value={profile.xp - craft.xpFloor}
          total={craft.xpNext - craft.xpFloor}
          label={format(h.result.toCraft, { xp: formatNumber(locale, craft.xpNext - profile.xp), craft: names[craft.next] })}
          start={format(h.result.toCraft, { xp: formatNumber(locale, craft.xpNext - profile.xp), craft: names[craft.next] })}
        />
      ) : (
        <p className="mt-2 font-sans text-caption text-ink-700">{h.result.topCraft}</p>
      )}
      <ol aria-label={h.crafts.title} className="crafts mt-7" style={{ '--pos': (craft.index + (craft.next ? craft.share : 0)) / (CRAFTS.length - 1) } as React.CSSProperties}>
        {CRAFTS.map((c, index) => (
          <li key={c.key} data-reached={index <= craft.index || undefined} aria-current={index === craft.index ? 'step' : undefined}>
            <i aria-hidden />
            <span>{names[c.key]}</span>
            <span className="font-normal tabular-nums text-ink-700">{formatNumber(locale, xpToReachLevel(c.minLevel))} XP</span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function EarnedSection({ profile, locale, h }: { profile: UserProfile; locale: Locale; h: H }) {
  // Newest first: the last one earned is the one the student came to see.
  const earned = [...profile.achievements].reverse()
  return (
    <section aria-labelledby="conquistadas">
      <h2 id="conquistadas" className="font-display text-sub font-semibold text-ink-900">{h.page.earned}</h2>
      {earned.length === 0 ? (
        <p className="mt-2 font-display text-body text-ink-700">{h.page.none}</p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          {earned.map(({ key, unlockedAt }) => (
            <li key={key} className="grid justify-items-center gap-2 text-center font-sans text-caption">
              <AchievementMedal achievement={key} size={64} />
              <span className="font-semibold text-ink-900">{h.achievements.items[key].name}</span>
              <span className="text-ink-700">{formatDate(locale, unlockedAt, { day: 'numeric', month: 'short' })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function OnTheWay({ profile, locale, h }: { profile: UserProfile; locale: Locale; h: H }) {
  const upcoming = profile.upcomingAchievements ?? (profile.nextAchievement ? [profile.nextAchievement] : [])
  return (
    <section aria-labelledby="a-caminho">
      <h2 id="a-caminho" className="font-display text-sub font-semibold text-ink-900">{h.page.onTheWay}</h2>
      {upcoming.length === 0 ? (
        <p className="mt-2 font-display text-body text-ink-700">{h.page.allEarned}</p>
      ) : (
        <ul className="mt-4 grid gap-4 sm:grid-cols-3">
          {upcoming.map((a) => {
            const item = h.achievements.items[a.key]
            return (
              <li key={a.key} className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3">
                <AchievementMedal achievement={a.key} locked size={48} />
                <div className="min-w-0 font-sans text-caption">
                  <p className="font-semibold text-ink-900">{item.name}</p>
                  <Ruler
                    thin
                    className="mt-1.5"
                    value={a.current}
                    total={a.target}
                    label={item.detail}
                    start={format(h.achievements.nextProgress, { current: formatNumber(locale, a.current), target: formatNumber(locale, a.target) })}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
