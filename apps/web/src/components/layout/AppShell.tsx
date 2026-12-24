'use client'

import {
  Suspense,
  use,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BookMarked,
  ChartColumn,
  ChevronRight,
  Download,
  KeyRound,
  ListOrdered,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { logoutAction } from '@/app/actions/auth.actions'
import { cn } from '@/lib/cn'
import { BrandLogo, BrandSymbol } from '@/components/ui'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { ThemeSwitcher } from '@/components/ThemeSwitcher'
import { GoalRing } from '@/components/habit/GoalRing'
import { PomodoroChip, PomodoroEngine } from '@/components/habit/Pomodoro'
import type { TodaySummary } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { splitLocalePrefix } from '@/i18n/negotiate'
import type { Messages } from '@/i18n/messages'
import { toRoman, type DeskSummary } from '@/lib/shell-desk'
import { TRAIL_PATH } from '@/lib/trail'
import {
  isSidebarShortcut,
  readSidebarCollapsed,
  setSidebarCollapsed,
  subscribeSidebar,
} from '@/lib/sidebar-preference'

export interface ShellUser {
  name: string | null
  email: string
  isAdmin: boolean
  isGuest: boolean
}

type NavLabel = keyof Messages['common']['nav']

// The chapters of the contents, numbered in this order. `counter` puts the cards due today
// beside the chapter, in the ribbon's red: on "Cartões", where the number says what it counts.
// The profile is no chapter: the drawer's name card (the avatar on the rail) opens it, so the
// cards took its line and the menu kept its height.
interface Chapter {
  href: string
  label: NavLabel
  counter?: 'reviews'
}

export const CARDS_PATH = '/cartoes'

const CHAPTERS: Chapter[] = [
  { href: '/painel', label: 'today' },
  { href: CARDS_PATH, label: 'cards', counter: 'reviews' },
  { href: '/openings', label: 'openings' },
  { href: '/treino', label: 'training' },
  { href: '/play', label: 'games' },
]

interface AdminItem {
  href: string
  label: NavLabel
  icon: LucideIcon
}

const ADMIN_NAV: AdminItem[] = [
  { href: '/admin/import', label: 'importStudy', icon: Download },
  { href: '/admin/cursos', label: 'courses', icon: BookMarked },
  { href: '/admin/codigos', label: 'accessCodes', icon: KeyRound },
  { href: '/admin/pedidos', label: 'courseRequests', icon: ListOrdered },
  { href: '/admin/numeros', label: 'metrics', icon: ChartColumn },
]

// Lessons are reached from the library, so they keep "Biblioteca" highlighted. The
// address may carry the language prefix (/en/openings) when the visitor came from a link.
function isActive(fullPathname: string, href: string): boolean {
  const { pathname } = splitLocalePrefix(fullPathname)
  if (href === '/openings') return pathname.startsWith('/openings') || pathname.startsWith('/lessons')
  return pathname.startsWith(href)
}

// The lesson keeps the whole phone screen: its own sticky footer holds the actions, and a second
// bar at the bottom would hide the board's last rank.
function isLesson(fullPathname: string): boolean {
  return splitLocalePrefix(fullPathname).pathname.startsWith('/lessons')
}

// The rail's label: shown beside the control on hover or keyboard focus. The control carries the
// same text as its aria-label, so this copy is hidden from screen readers. At rest it is not drawn
// at all (display none), so the hidden labels do not widen the rail past its 72 px.
function RailTip({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-surface-inverse px-2.5 py-1 text-caption font-semibold text-surface-card opacity-0 shadow-md transition-[opacity,display] transition-discrete duration-150 group-hover:block group-hover:opacity-100 group-focus-visible:block group-focus-visible:opacity-100 group-has-[:focus-visible]:block group-has-[:focus-visible]:opacity-100 starting:group-hover:opacity-0 starting:group-focus-visible:opacity-0 motion-reduce:transition-none"
    >
      {children}
    </span>
  )
}

function GuestNotice() {
  const { t } = useI18n()
  return (
    <p className="px-4 sm:px-6 lg:px-8 2xl:px-10 py-2 border-b border-border-subtle bg-surface-sunken text-caption text-ink-600">
      {t.common.guest.notice}<span className="hidden sm:inline">{t.common.guest.noticeDetail}</span>.{' '}
      <Link href="/register" className="link-pen">
        {t.common.guest.createAccount}
      </Link>
    </p>
  )
}

type DeskPromise = Promise<DeskSummary | null>

// The day's goal as a brass ring on walnut, a link to the dashboard (where the goal is changed).
function WoodGoalRing({ today, size = 34 }: { today: TodaySummary; size?: number }) {
  const { t, locale } = useI18n()
  const { dailyGoal } = today
  const label = format(t.habit.goal.ring, { xp: formatNumber(locale, dailyGoal.xp), goal: formatNumber(locale, dailyGoal.goal) })
  return (
    <GoalRing ratio={dailyGoal.ratio} size={size} stroke={3.5} label={label} trackClassName="stroke-white/15">
      {dailyGoal.reached && <span className="text-caption font-bold text-brass-light">✓</span>}
    </GoalRing>
  )
}

// The count beside a chapter. It waits for the desk data without holding the menu back.
function ChapterCount({ desk, variant }: { desk: DeskPromise; variant: 'toc' | 'rail' | 'tab' }) {
  const { t, locale } = useI18n()
  const summary = use(desk)
  const count = summary?.pendingReviews ?? 0
  if (count === 0) return null
  return (
    <>
      <span
        aria-hidden
        className={cn(
          'rounded-full bg-ribbon text-on-ribbon font-semibold tabular-nums text-center',
          variant === 'toc' && 'min-w-6 h-[22px] px-1.5 text-caption leading-[22px]',
          variant === 'rail' && 'absolute -top-1 -right-1 min-w-5 h-5 px-1 text-[13px] leading-5',
          variant === 'tab' && 'absolute top-1.5 left-[calc(50%+10px)] min-w-[18px] h-[18px] px-1 text-[13px] leading-[18px]',
        )}
      >
        {formatNumber(locale, count)}
      </span>
      <span className="sr-only">, {plural(locale, count, t.common.desk.pending)}</span>
    </>
  )
}

interface ChapterLinkProps {
  chapter: Chapter
  index: number
  pathname: string
  onNavigate: () => void
  collapsed: boolean
  desk: DeskPromise
}

function ChapterLink({ chapter, index, pathname, onNavigate, collapsed, desk }: ChapterLinkProps) {
  const { t } = useI18n()
  const active = isActive(pathname, chapter.href)
  const label = t.common.nav[chapter.label]
  const numeral = toRoman(index + 1).toLowerCase()
  const count = chapter.counter ? (
    <Suspense fallback={null}>
      <ChapterCount desk={desk} variant={collapsed ? 'rail' : 'toc'} />
    </Suspense>
  ) : null

  if (collapsed) {
    return (
      <Link
        href={chapter.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'toc-link toc-rail group relative flex h-11 w-11 items-center justify-center rounded-[6px] smallcaps text-[19px] transition-colors duration-150',
          active ? 'text-brass-light bg-white/[.09] ring-1 ring-inset ring-brass/35' : 'text-on-wood-muted hover:bg-white/[.07] hover:text-on-wood',
        )}
      >
        <span aria-hidden>{numeral}</span>
        <span className="sr-only">{label}</span>
        {count}
        <RailTip>{label}</RailTip>
      </Link>
    )
  }

  return (
    <Link
      href={chapter.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'toc-link relative grid min-h-10 grid-cols-[26px_auto_minmax(12px,1fr)_auto] items-baseline gap-2 rounded-[4px] pl-2 pr-2.5 pt-[9px] pb-[7px] text-[18px] leading-tight no-underline transition-colors duration-150',
        active
          ? 'text-brass-light font-semibold bg-white/[.09] ring-1 ring-inset ring-brass/35'
          : 'text-on-wood hover:bg-white/[.07]',
      )}
    >
      <span aria-hidden className={cn('smallcaps text-right text-[18px]', active ? 'text-brass-light' : 'text-on-wood-muted')}>
        {numeral}
      </span>
      <span>{label}</span>
      <span aria-hidden className="toc-leader" />
      <span className="flex justify-end">{count}</span>
    </Link>
  )
}

// The admin pages behind one control, so the menu keeps its height. The list opens as a
// popover beside the button: it lives in the top layer, so the sidebar never clips or scrolls it.
function AdminMenu({ pathname, onNavigate, collapsed, iconOnly = false }: { pathname: string; onNavigate: () => void; collapsed: boolean; iconOnly?: boolean }) {
  const { t } = useI18n()
  const menuRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const menuId = `admin-menu-${id.replace(/[^\w-]/g, '')}`
  const anchor = `--${menuId}`
  const label = t.common.nav.admin
  const active = ADMIN_NAV.some((item) => isActive(pathname, item.href))

  return (
    <>
      <button
        type="button"
        popoverTarget={menuId}
        aria-label={collapsed || iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        style={{ anchorName: anchor } as CSSProperties}
        className={cn(
          'group relative flex items-center rounded-[6px] text-[16px] transition-colors duration-150',
          collapsed ? 'h-11 w-11 justify-center' : iconOnly ? 'h-10 w-10 shrink-0 justify-center' : 'min-h-10 w-full gap-3 px-2.5 py-2 text-left',
          active ? 'text-brass-light font-semibold bg-white/[.09]' : 'text-on-wood-muted hover:bg-white/[.07] hover:text-on-wood',
        )}
      >
        <Wrench aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
        {collapsed || iconOnly ? (
          <RailTip>{label}</RailTip>
        ) : (
          <>
            <span className="flex-1">{label}</span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.6} />
          </>
        )}
      </button>
      <div
        ref={menuRef}
        id={menuId}
        popover="auto"
        aria-label={label}
        style={{ positionAnchor: anchor } as CSSProperties}
        className="admin-menu w-60 rounded-[6px] p-1.5 text-on-wood"
      >
        <p className="smallcaps px-2.5 pt-1 pb-1.5 text-[20px] text-brass-light">{label}</p>
        <ul className="grid gap-0.5">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon
            const current = isActive(pathname, item.href)
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => {
                    menuRef.current?.hidePopover()
                    onNavigate()
                  }}
                  aria-current={current ? 'page' : undefined}
                  className={cn(
                    'flex min-h-10 items-center gap-3 rounded-[6px] px-2.5 py-2 text-[16px] no-underline transition-colors duration-150',
                    current ? 'text-brass-light font-semibold bg-white/[.09]' : 'text-on-wood-muted hover:bg-white/[.07] hover:text-on-wood',
                  )}
                >
                  <Icon aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
                  {t.common.nav[item.label]}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}

// The beginner trail, always one click away from the menu, whatever the student did or answered
// on the dashboard. Not a numbered chapter: a way in, like a bookmark.
function TrailLink({ pathname, onNavigate, collapsed }: { pathname: string; onNavigate: () => void; collapsed: boolean }) {
  const { t } = useI18n()
  const active = isActive(pathname, TRAIL_PATH)
  const label = t.common.nav.trail
  return (
    <Link
      href={TRAIL_PATH}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        'group relative flex items-center rounded-[6px] text-[16px] no-underline transition-colors duration-150',
        collapsed ? 'h-11 w-11 justify-center' : 'min-h-10 min-w-0 flex-1 gap-3 px-2.5 py-2',
        active ? 'text-brass-light font-semibold bg-white/[.09]' : 'text-on-wood-muted hover:bg-white/[.07] hover:text-on-wood',
      )}
    >
      <Route aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.6} />
      {collapsed ? <RailTip>{label}</RailTip> : <span className="truncate">{label}</span>}
    </Link>
  )
}

const SIDEBAR_ID = 'app-sidebar'

function CollapseToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t } = useI18n()
  const label = collapsed ? t.common.nav.expandMenu : t.common.nav.collapseMenu
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      aria-expanded={!collapsed}
      aria-controls={SIDEBAR_ID}
      aria-keyshortcuts="["
      className="group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[6px] text-on-wood-muted transition-colors hover:bg-white/10 hover:text-on-wood"
    >
      <Icon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.6} />
      <RailTip>
        {label} <kbd className="ml-1 font-mono opacity-70">[</kbd>
      </RailTip>
    </button>
  )
}

// "Na mesa hoje": the day's goal, the streak and the level, from the data the app already
// has. `extra` is the place kept for what comes next (the study timer); nothing is drawn for it
// until it exists.
function DeskDrawer({
  desk,
  today,
  user,
  onNavigate,
  extra,
}: {
  desk: DeskPromise
  today: TodaySummary | null
  user: ShellUser
  onNavigate: () => void
  extra?: ReactNode
}) {
  const { t, locale } = useI18n()
  const summary = use(desk)
  const text = t.common.desk
  const displayName = user.isGuest ? t.common.guest.name : user.name || user.email

  return (
    <section aria-label={text.title} className="desk-drawer grid gap-2.5 rounded-[6px] px-3 pt-5 pb-2.5">
      <p className="smallcaps text-center text-[20px] text-brass-light">{text.title}</p>
      {today && (
        <Link href="/painel" onClick={onNavigate} className="flex items-center gap-3 rounded-[4px] no-underline hover:bg-white/[.05]">
          <WoodGoalRing today={today} />
          <span className="grid gap-0.5 leading-tight">
            <span className="text-[16px] text-on-wood-muted">{t.habit.goal.title}</span>
            <span className="text-[16px] font-semibold tabular-nums text-on-wood">
              {format(t.habit.goal.progress, { xp: formatNumber(locale, today.dailyGoal.xp), goal: formatNumber(locale, today.dailyGoal.goal) })}
            </span>
          </span>
        </Link>
      )}
      {/* The day's cards are counted beside "Cartões" (the red badge) and listed on that page:
          the drawer does not count them again. On a short screen the streak and the timer give
          way; the dashboard shows both. */}
      {(today || summary) && (
        <div className="grid gap-0.5 short:hidden">
          <p className="flex items-baseline justify-between gap-2 text-[16px] text-on-wood-muted">
            <span>{text.streak}</span>
            <b className="font-semibold tabular-nums text-on-wood">{plural(locale, today?.streak ?? summary?.streak ?? 0, text.days)}</b>
          </p>
        </div>
      )}
      <div className="short:hidden">{extra ?? <PomodoroChip tone="wood" />}</div>
      <Link
        href="/profile"
        onClick={onNavigate}
        aria-label={`${t.common.nav.viewProfile}: ${displayName}`}
        className="group flex items-center gap-2.5 rounded-[4px] bg-white/[.05] p-2 no-underline ring-1 ring-inset ring-brass/30 transition-colors hover:bg-white/[.09]"
      >
        <span aria-hidden className="brass-disc flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-[19px] font-semibold italic">
          {displayName.charAt(0).toUpperCase()}
        </span>
        <span className="grid min-w-0 flex-1 gap-1">
          <span className="truncate text-[16px] font-semibold leading-tight text-on-wood">{displayName}</span>
          {summary && (
            <>
              <span className="flex justify-between gap-2 text-caption leading-none text-on-wood-muted">
                <span>{format(text.level, { level: formatNumber(locale, summary.level) })}</span>
                <span className="tabular-nums text-brass-light">{format(text.xp, { xp: formatNumber(locale, summary.xp) })}</span>
              </span>
              <span
                className="brass-track"
                role="progressbar"
                aria-label={format(text.toNext, { xp: formatNumber(locale, summary.xpToNext), level: formatNumber(locale, summary.level + 1) })}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={summary.levelPercent}
              >
                <span style={{ width: `${summary.levelPercent}%` }} />
              </span>
            </>
          )}
        </span>
      </Link>
    </section>
  )
}

interface SidebarContentProps {
  user: ShellUser
  today: TodaySummary | null
  pathname: string
  onNavigate: () => void
  desk: DeskPromise
  deskExtra?: ReactNode
  // Only the desktop sidebar collapses; the phone drawer always shows the full menu.
  collapsed?: boolean
  onToggle?: () => void
}

export function SidebarContent({ user, today, pathname, onNavigate, desk, deskExtra, collapsed = false, onToggle }: SidebarContentProps) {
  const { t } = useI18n()
  const displayName = user.isGuest ? t.common.guest.name : user.name || user.email

  if (collapsed) {
    return (
      <div className="flex h-full flex-col items-center px-3.5 py-4">
        <Link href="/painel" aria-label="Casa Philidor" className="flex h-11 w-11 items-center justify-center rounded-[6px] no-underline">
          <BrandSymbol tone="wood" className="h-9 w-9" />
        </Link>
        {onToggle && (
          <div className="pt-1 pb-3">
            <CollapseToggle collapsed onToggle={onToggle} />
          </div>
        )}

        <nav aria-label={t.common.nav.main}>
          <ol className="flex flex-col items-center gap-0.5">
            {CHAPTERS.map((chapter, index) => (
              <li key={chapter.href}>
                <ChapterLink chapter={chapter} index={index} pathname={pathname} onNavigate={onNavigate} collapsed desk={desk} />
              </li>
            ))}
          </ol>
          <div role="separator" className="mx-auto my-2 h-px w-8 bg-brass/40" />
          <div className="flex flex-col items-center gap-0.5">
            <TrailLink pathname={pathname} onNavigate={onNavigate} collapsed />
            {user.isAdmin && <AdminMenu pathname={pathname} onNavigate={onNavigate} collapsed />}
          </div>
        </nav>

        {/* The goal and the timer give way on a short screen; both are on the dashboard. */}
        {today && (
          <Link href="/painel" onClick={onNavigate} className="group relative mt-3 flex h-11 w-11 short:hidden items-center justify-center rounded-[6px] no-underline hover:bg-white/10">
            <WoodGoalRing today={today} size={32} />
          </Link>
        )}
        <PomodoroChip compact tone="wood" className="mt-1 short:hidden" />

        <div className="flex-1" />

        {/* Language and theme share one row (wider than the rail's column, as wide as the rail
            allows), so the theme adds no height: the rail must fit in 600 px with the admin menu.
            The row anchors the tips, so neither covers the other button. */}
        <div role="group" aria-label={t.common.theme.group} className="relative -mx-2.5 mb-1 flex">
          <div className="group">
            <LanguageSwitcher narrow tone="wood" />
            <RailTip>{t.common.language.choose}</RailTip>
          </div>
          <div className="group">
            <ThemeSwitcher narrow tone="wood" />
            <RailTip>{t.common.theme.choose}</RailTip>
          </div>
        </div>

        <Link
          href="/profile"
          onClick={onNavigate}
          aria-label={`${t.common.nav.viewProfile}: ${displayName}`}
          className="group relative flex h-11 w-11 items-center justify-center rounded-[6px] no-underline hover:bg-white/10"
        >
          <span aria-hidden className="brass-disc flex h-9 w-9 items-center justify-center rounded-full font-display text-[19px] font-semibold italic">
            {displayName.charAt(0).toUpperCase()}
          </span>
          <RailTip>{displayName}</RailTip>
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label={t.common.nav.logout}
            className="group relative flex h-11 w-11 items-center justify-center rounded-[6px] text-on-wood-muted hover:bg-white/10 hover:text-on-wood"
          >
            <LogOut aria-hidden className="h-4 w-4" strokeWidth={1.6} />
            <RailTip>{t.common.nav.logout}</RailTip>
          </button>
        </form>
      </div>
    )
  }

  return (
    // Everything fits from 600 px of height, so the desktop menu never scrolls; below that (a
    // laptop zoomed in) scrolling is the last resort. The phone drawer has no toggle and may scroll
    // down on a phone lying on its side, never sideways.
    <div
      className={cn(
        'flex h-full flex-col px-4 pt-4 pb-3',
        onToggle ? 'overflow-hidden [@media(max-height:599px)]:overflow-y-auto' : 'overflow-x-hidden overflow-y-auto',
      )}
    >
      <div className="flex items-center justify-between gap-2 pb-4 pl-1">
        <Link href="/painel" onClick={onNavigate} className="no-underline">
          <BrandLogo tone="wood" className="h-8" />
        </Link>
        {onToggle && <CollapseToggle collapsed={false} onToggle={onToggle} />}
      </div>

      <nav aria-label={t.common.nav.main}>
        <ol className="grid gap-0.5 pl-1">
          {CHAPTERS.map((chapter, index) => (
            <li key={chapter.href}>
              <ChapterLink chapter={chapter} index={index} pathname={pathname} onNavigate={onNavigate} collapsed={false} desk={desk} />
            </li>
          ))}
        </ol>

        {/* The trail and, for an admin, the tools share one row: the menu keeps its height. */}
        <div className="mt-3 flex items-center gap-1 border-t border-brass/25 pt-2 pl-1">
          <TrailLink pathname={pathname} onNavigate={onNavigate} collapsed={false} />
          {user.isAdmin && <AdminMenu pathname={pathname} onNavigate={onNavigate} collapsed={false} iconOnly />}
        </div>
      </nav>

      <div className="min-h-4 flex-1" />

      <Suspense fallback={null}>
        <DeskDrawer desk={desk} today={today} user={user} onNavigate={onNavigate} extra={deskExtra} />
      </Suspense>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div role="group" aria-label={t.common.theme.group} className="flex items-center gap-1">
          <LanguageSwitcher tone="wood" />
          <ThemeSwitcher tone="wood" />
        </div>
        <form action={logoutAction}>
          <button
            type="submit"
            className="flex h-9 items-center gap-2 rounded-[6px] px-2 text-caption text-on-wood-muted hover:bg-white/10 hover:text-on-wood"
          >
            <LogOut aria-hidden className="h-4 w-4" strokeWidth={1.6} />
            {t.common.nav.logout}
          </button>
        </form>
      </div>
    </div>
  )
}

// The phone's dictionary tabs: the same chapters, the current one raised as paper with the ribbon.
function TabBar({ pathname, desk }: { pathname: string; desk: DeskPromise }) {
  const { t } = useI18n()
  return (
    <nav
      aria-label={t.common.nav.main}
      className="wood-tabs lg:hidden fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 px-1.5 pb-[calc(6px+env(safe-area-inset-bottom))]"
    >
      {CHAPTERS.map((chapter, index) => {
        const active = isActive(pathname, chapter.href)
        return (
          <Link
            key={chapter.href}
            href={chapter.href}
            aria-current={active ? 'page' : undefined}
            className="dict-tab relative grid min-h-[58px] content-center justify-items-center gap-0.5 rounded-b-[10px] px-0.5 pt-2 pb-1.5 no-underline"
          >
            <span aria-hidden className="dict-numeral smallcaps text-[18px] leading-none">
              {toRoman(index + 1).toLowerCase()}
            </span>
            <span className={cn('text-caption leading-tight', active && 'font-semibold')}>{t.common.nav[chapter.label]}</span>
            {chapter.counter && (
              <Suspense fallback={null}>
                <ChapterCount desk={desk} variant="tab" />
              </Suspense>
            )}
          </Link>
        )
      })}
    </nav>
  )
}

interface AppShellProps {
  user: ShellUser
  // The day's goal and streak; null when the API could not answer.
  today: TodaySummary | null
  // What the layout read from the sidebar cookie, so the first paint already has the right width.
  initialCollapsed: boolean
  // Today's reviews, streak and level, still loading: the shell draws at once and fills them in.
  desk: DeskPromise
  // What the drawer "Na mesa hoje" shows under the streak; the focus timer when absent.
  deskExtra?: ReactNode
  children: ReactNode
}

const DESKTOP_QUERY = '(min-width: 1024px)'

export default function AppShell({ user, today, initialCollapsed, desk, deskExtra, children }: AppShellProps) {
  const { t } = useI18n()
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = () => setDrawerOpen(false)
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    () => readSidebarCollapsed() ?? initialCollapsed,
    () => initialCollapsed,
  )
  const toggleSidebar = () => setSidebarCollapsed(!collapsed)
  const showTabs = !isLesson(pathname)
  const current =
    CHAPTERS.find((chapter) => isActive(pathname, chapter.href))?.label ??
    ADMIN_NAV.find((item) => isActive(pathname, item.href))?.label ??
    (isActive(pathname, TRAIL_PATH) ? 'trail' : isActive(pathname, '/profile') ? 'profile' : undefined)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null
      const { key, ctrlKey, metaKey, altKey } = event
      if (!isSidebarShortcut({ key, ctrlKey, metaKey, altKey, target })) return
      if (!window.matchMedia(DESKTOP_QUERY).matches) return
      event.preventDefault()
      setSidebarCollapsed(!collapsed)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [collapsed])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  return (
    <div className="flex min-h-screen bg-surface-app text-ink-900 font-body">
      {/* Only the width moves; the main column is flex-1, so it takes the space back in step. While
          expanding, the full menu is already at its final width and the aside clips it, so the labels
          are revealed instead of reflowing. The rail lets its labels spill out to the right. */}
      <aside
        id={SIDEBAR_ID}
        className={cn(
          'wood-side hidden lg:block shrink-0 sticky top-0 z-30 h-screen transition-[width] duration-200 ease-(--ease-out) motion-reduce:transition-none',
          collapsed ? 'w-18' : 'w-(--sidebar-width) overflow-hidden',
        )}
      >
        <div className={cn('h-full', collapsed ? 'w-18' : 'w-(--sidebar-width)')}>
          <SidebarContent
            user={user}
            today={today}
            pathname={pathname}
            onNavigate={closeDrawer}
            desk={desk}
            deskExtra={deskExtra}
            collapsed={collapsed}
            onToggle={toggleSidebar}
          />
        </div>
      </aside>

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t.common.nav.menu}>
          <div className="drawer-backdrop absolute inset-0 bg-scrim" onClick={closeDrawer} />
          <aside id="app-drawer" className="wood-side drawer-panel absolute inset-y-0 left-0 w-(--sidebar-width) max-w-[85vw] shadow-xl">
            <button
              type="button"
              onClick={closeDrawer}
              aria-label={t.common.nav.closeMenu}
              className="absolute top-5 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-[6px] text-on-wood-muted hover:bg-white/10 hover:text-on-wood"
            >
              <X className="h-5 w-5" strokeWidth={1.6} />
            </button>
            <SidebarContent user={user} today={today} pathname={pathname} onNavigate={closeDrawer} desk={desk} deskExtra={deskExtra} />
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Below lg, PageHeader sticks at top-14 so it sits under this bar. */}
        <header className="wood-bar lg:hidden sticky top-0 z-30 flex h-14 items-center gap-2.5 pl-3 pr-2">
          <Link href="/painel" aria-label="Casa Philidor" className="flex h-11 w-11 items-center justify-center rounded-[6px] no-underline">
            <BrandSymbol tone="wood" className="h-9 w-9" />
          </Link>
          <p className="min-w-0 flex-1 truncate font-display text-[18px] italic leading-tight">
            {current ? t.common.nav[current] : null}
          </p>
          <PomodoroChip compact tone="wood" />
          {today && (
            <Link href="/painel" className="flex h-11 w-11 items-center justify-center rounded-[6px] no-underline hover:bg-white/10">
              <WoodGoalRing today={today} size={30} />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t.common.nav.openMenu}
            aria-expanded={drawerOpen}
            aria-controls="app-drawer"
            className="flex h-11 w-11 items-center justify-center rounded-[6px] text-brass-light hover:bg-white/10"
          >
            <Menu className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </header>

        {/* The lesson carries its own compact notice in its header, so it keeps the whole screen. */}
        {user.isGuest && !isLesson(pathname) && <GuestNotice />}

        {children}

        {showTabs && (
          <>
            {/* Room for the fixed tabs, so the end of the page is not hidden under them. */}
            <div aria-hidden className="lg:hidden h-[calc(var(--tabbar-height)+env(safe-area-inset-bottom))] shrink-0" />
            <TabBar pathname={pathname} desk={desk} />
          </>
        )}
      </div>
      <PomodoroEngine />
    </div>
  )
}
