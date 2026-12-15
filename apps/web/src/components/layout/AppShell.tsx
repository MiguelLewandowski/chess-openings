'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  BookOpen,
  ChartColumn,
  Download,
  KeyRound,
  ListOrdered,
  LogOut,
  NotebookPen,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { logoutAction } from '@/app/actions/auth.actions'
import { cn } from '@/lib/cn'
import { BrandLogo, BrandSymbol } from '@/components/ui'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { TodayBadge } from '@/components/habit/TodayBadge'
import { PomodoroChip, PomodoroEngine } from '@/components/habit/Pomodoro'
import type { TodaySummary } from '@chess-openings/domain'
import { useI18n } from '@/i18n/client'
import { splitLocalePrefix } from '@/i18n/negotiate'
import type { Messages } from '@/i18n/messages'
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

interface NavItem {
  href: string
  label: NavLabel
  icon: LucideIcon
}

const NAV: NavItem[] = [
  { href: '/painel', label: 'today', icon: NotebookPen },
  { href: '/openings', label: 'openings', icon: BookOpen },
  { href: '/profile', label: 'profile', icon: UserRound },
]

const ADMIN_NAV: NavItem[] = [
  { href: '/admin/import', label: 'importStudy', icon: Download },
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

function Logo({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <Link href="/painel" className="flex h-11 w-11 items-center justify-center rounded-[8px] no-underline">
        <BrandSymbol className="h-8 w-8" />
      </Link>
    )
  }
  return (
    <Link href="/painel" className="flex items-center gap-2.5 no-underline">
      <BrandLogo className="h-9" />
    </Link>
  )
}

// The rail's label: shown beside the icon on hover or keyboard focus. The control carries the
// same text as its aria-label, so this copy is hidden from screen readers.
function RailTip({ children }: { children: React.ReactNode }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-[6px] bg-ink-900 px-2 py-1 text-[12px] font-semibold text-surface-card opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 motion-reduce:transition-none"
    >
      {children}
    </span>
  )
}

function GuestNotice() {
  const { t } = useI18n()
  return (
    <p className="px-4 sm:px-6 lg:px-8 2xl:px-10 py-2 border-b border-border-subtle bg-surface-sunken text-[13px] text-ink-600">
      {t.common.guest.notice}<span className="hidden sm:inline">{t.common.guest.noticeDetail}</span>.{' '}
      <Link href="/register" className="text-accent font-semibold hover:underline underline-offset-4">
        {t.common.guest.createAccount}
      </Link>
    </p>
  )
}

interface NavLinkProps {
  item: NavItem
  pathname: string
  onNavigate: () => void
  collapsed: boolean
}

function NavLink({ item, pathname, onNavigate, collapsed }: NavLinkProps) {
  const { t } = useI18n()
  const active = isActive(pathname, item.href)
  const Icon = item.icon
  const label = t.common.nav[item.label]

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        'group relative flex items-center rounded-[8px] text-[14px] transition-[background-color,color,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.98]',
        collapsed ? 'h-11 w-11 justify-center' : 'gap-3 px-2.5 py-2.5',
        active
          ? 'bg-accent-soft text-accent font-semibold'
          : 'text-ink-500 font-medium hover:bg-surface-sunken hover:text-ink-900',
      )}
    >
      <Icon aria-hidden className="w-[18px] h-[18px] shrink-0" />
      {collapsed ? <RailTip>{label}</RailTip> : label}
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
      className="group relative h-11 w-11 shrink-0 rounded-[8px] flex items-center justify-center text-ink-500 hover:text-ink-900 hover:bg-surface-sunken transition-colors"
    >
      <Icon aria-hidden className="w-[18px] h-[18px]" />
      <RailTip>
        {label} <kbd className="ml-1 font-mono opacity-70">[</kbd>
      </RailTip>
    </button>
  )
}

interface SidebarContentProps {
  user: ShellUser
  today: TodaySummary | null
  pathname: string
  onNavigate: () => void
  // Only the desktop sidebar collapses; the phone drawer always shows the full menu.
  collapsed?: boolean
  onToggle?: () => void
}

function SidebarContent({ user, today, pathname, onNavigate, collapsed = false, onToggle }: SidebarContentProps) {
  const { t } = useI18n()
  // A guest's name is stored in Portuguese by the API; the menu names the guest in its language.
  const displayName = user.isGuest ? t.common.guest.name : user.name || user.email
  const initial = displayName.charAt(0).toUpperCase()

  if (collapsed) {
    return (
      <div className="flex flex-col items-center h-full px-3.5 py-5">
        <Logo compact />
        {onToggle && (
          <div className="pt-2 pb-3">
            <CollapseToggle collapsed onToggle={onToggle} />
          </div>
        )}

        <nav className="flex flex-col items-center gap-0.5" aria-label={t.common.nav.main}>
          {NAV.map((item) => (
            <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed />
          ))}

          {user.isAdmin && (
            <>
              <div role="separator" aria-label={t.common.nav.admin} className="my-3 h-px w-8 bg-border-subtle" />
              {ADMIN_NAV.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed />
              ))}
            </>
          )}
        </nav>

        {today && (
          <div className="mt-4 flex flex-col items-center">
            <TodayBadge today={today} compact className="flex-col !gap-0.5" />
          </div>
        )}
        <PomodoroChip compact className="mt-2" />

        <div className="flex-1" />

        <div className="group relative mb-2">
          <LanguageSwitcher compact />
          <RailTip>{t.common.language.choose}</RailTip>
        </div>

        <div className="flex flex-col items-center gap-1 p-0.5 rounded-[10px] bg-surface-sunken">
          <Link
            href="/profile"
            onClick={onNavigate}
            aria-label={`${t.common.nav.viewProfile}: ${displayName}`}
            className="group relative h-11 w-11 rounded-[8px] flex items-center justify-center hover:bg-surface-card transition-colors"
          >
            <span
              aria-hidden
              className="w-9 h-9 rounded-full bg-accent text-on-accent flex items-center justify-center font-display font-semibold text-[17px]"
            >
              {initial}
            </span>
            <RailTip>{displayName}</RailTip>
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              aria-label={t.common.nav.logout}
              className="group relative h-11 w-11 rounded-[8px] flex items-center justify-center text-ink-500 hover:text-ink-900 hover:bg-surface-card transition-colors"
            >
              <LogOut aria-hidden className="w-4 h-4" />
              <RailTip>{t.common.nav.logout}</RailTip>
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full px-3.5 py-5">
      <div className="flex items-center justify-between gap-2 pl-2 pb-5">
        <Logo />
        {onToggle && <CollapseToggle collapsed={false} onToggle={onToggle} />}
      </div>

      <nav className="flex flex-col gap-0.5" aria-label={t.common.nav.main}>
        {NAV.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed={false} />
        ))}

        {user.isAdmin && (
          <>
            <p className="px-2.5 pt-5 pb-1.5 text-[13px] font-semibold text-ink-500">
              {t.common.nav.admin}
            </p>
            {ADMIN_NAV.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} collapsed={false} />
            ))}
          </>
        )}
      </nav>

      {today && <TodayBadge today={today} className="mt-5 self-start" />}
      <PomodoroChip className="mt-1 self-start" />

      <div className="flex-1" />

      <LanguageSwitcher className="self-start mb-2 ml-1" />

      <div className="flex items-center gap-1 p-1.5 rounded-[8px] bg-surface-sunken">
        <Link
          href="/profile"
          onClick={onNavigate}
          title={t.common.nav.viewProfile}
          className="flex items-center gap-2.5 min-w-0 flex-1 p-1 rounded-[6px] hover:bg-surface-card transition-colors"
        >
          <div
            aria-hidden
            className="w-9 h-9 shrink-0 rounded-full bg-accent text-on-accent flex items-center justify-center font-display font-semibold text-[17px]"
          >
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-ink-900 truncate">{displayName}</p>
            {/* A guest's e-mail is synthetic; showing it would only confuse. */}
            {user.name && !user.isGuest && <p className="text-[12px] text-ink-500 truncate">{user.email}</p>}
          </div>
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            title={t.common.nav.logout}
            aria-label={t.common.nav.logout}
            className="w-8 h-8 shrink-0 rounded-[6px] flex items-center justify-center text-ink-500 hover:text-ink-900 hover:bg-surface-card transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}

interface AppShellProps {
  user: ShellUser
  // The day's goal and streak for the badge at the top; null when the API could not answer.
  today: TodaySummary | null
  // What the layout read from the sidebar cookie, so the first paint already has the right width.
  initialCollapsed: boolean
  children: React.ReactNode
}

const DESKTOP_QUERY = '(min-width: 1024px)'

export default function AppShell({ user, today, initialCollapsed, children }: AppShellProps) {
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
          'hidden lg:block shrink-0 sticky top-0 z-30 h-screen border-r border-border-subtle bg-surface-card transition-[width] duration-200 ease-(--ease-out) motion-reduce:transition-none',
          collapsed ? 'w-18' : 'w-(--sidebar-width) overflow-hidden',
        )}
      >
        <div className={cn('h-full', collapsed ? 'w-18' : 'w-(--sidebar-width)')}>
          <SidebarContent
            user={user}
            today={today}
            pathname={pathname}
            onNavigate={closeDrawer}
            collapsed={collapsed}
            onToggle={toggleSidebar}
          />
        </div>
      </aside>

      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={t.common.nav.menu}>
          <div className="drawer-backdrop absolute inset-0 bg-scrim" onClick={closeDrawer} />
          <aside id="app-drawer" className="drawer-panel absolute inset-y-0 left-0 w-(--sidebar-width) max-w-[85vw] bg-surface-card shadow-xl">
            <button
              type="button"
              onClick={closeDrawer}
              aria-label={t.common.nav.closeMenu}
              className="absolute top-4 right-3 w-8 h-8 rounded-[6px] flex items-center justify-center text-ink-500 hover:text-ink-900 hover:bg-surface-sunken"
            >
              <X className="w-5 h-5" />
            </button>
            <SidebarContent user={user} today={today} pathname={pathname} onNavigate={closeDrawer} />
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Below lg, PageHeader sticks at top-14 so it sits under this bar. */}
        <header className="lg:hidden sticky top-0 z-30 h-14 flex items-center gap-3 px-4 border-b border-border-subtle bg-surface-card/90 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t.common.nav.openMenu}
            aria-expanded={drawerOpen}
            aria-controls="app-drawer"
            className="w-9 h-9 -ml-1.5 rounded-[8px] flex items-center justify-center text-ink-700 hover:bg-surface-sunken"
          >
            <Menu className="w-5 h-5" />
          </button>
          <Logo />
          <div className="ml-auto flex items-center gap-1">
            <PomodoroChip compact />
            {today && <TodayBadge today={today} compact />}
          </div>
        </header>

        {user.isGuest && <GuestNotice />}

        {children}
      </div>
      <PomodoroEngine />
    </div>
  )
}
