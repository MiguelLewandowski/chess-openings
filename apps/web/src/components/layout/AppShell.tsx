'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, Download, KeyRound, LogOut, Menu, UserRound, X, type LucideIcon } from 'lucide-react'
import { logoutAction } from '@/app/actions/auth.actions'
import { cn } from '@/lib/cn'
import { BrandLogo } from '@/components/ui'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { useI18n } from '@/i18n/client'
import { splitLocalePrefix } from '@/i18n/negotiate'
import type { Messages } from '@/i18n/messages'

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
  { href: '/profile', label: 'profile', icon: UserRound },
  { href: '/openings', label: 'openings', icon: BookOpen },
]

const ADMIN_NAV: NavItem[] = [
  { href: '/admin/import', label: 'importStudy', icon: Download },
  { href: '/admin/codigos', label: 'accessCodes', icon: KeyRound },
]

// Lessons are reached from the openings catalog, so they keep "Aberturas" highlighted. The
// address may carry the language prefix (/en/openings) when the visitor came from a link.
function isActive(fullPathname: string, href: string): boolean {
  const { pathname } = splitLocalePrefix(fullPathname)
  if (href === '/openings') return pathname.startsWith('/openings') || pathname.startsWith('/lessons')
  return pathname.startsWith(href)
}

function Logo() {
  return (
    <Link href="/profile" className="flex items-center gap-2.5 no-underline">
      <BrandLogo className="h-9" />
    </Link>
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

function NavLink({ item, pathname, onNavigate }: { item: NavItem; pathname: string; onNavigate: () => void }) {
  const { t } = useI18n()
  const active = isActive(pathname, item.href)
  const Icon = item.icon

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 px-2.5 py-2.5 rounded-[8px] text-[14px] transition-[background-color,color,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.98]',
        active
          ? 'bg-accent-soft text-accent font-semibold'
          : 'text-ink-500 font-medium hover:bg-surface-sunken hover:text-ink-900',
      )}
    >
      <Icon className="w-[18px] h-[18px] shrink-0" />
      {t.common.nav[item.label]}
    </Link>
  )
}

function SidebarContent({ user, pathname, onNavigate }: { user: ShellUser; pathname: string; onNavigate: () => void }) {
  const { t } = useI18n()
  // A guest's name is stored in Portuguese by the API; the menu names the guest in its language.
  const displayName = user.isGuest ? t.common.guest.name : user.name || user.email

  return (
    <div className="flex flex-col h-full px-3.5 py-5">
      <div className="px-2 pb-5">
        <Logo />
      </div>

      <nav className="flex flex-col gap-0.5" aria-label={t.common.nav.main}>
        {NAV.map((item) => (
          <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
        ))}

        {user.isAdmin && (
          <>
            <p className="px-2.5 pt-5 pb-1.5 text-[13px] font-semibold text-ink-500">
              {t.common.nav.admin}
            </p>
            {ADMIN_NAV.map((item) => (
              <NavLink key={item.href} item={item} pathname={pathname} onNavigate={onNavigate} />
            ))}
          </>
        )}
      </nav>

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
            {displayName.charAt(0).toUpperCase()}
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

export default function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
  const { t } = useI18n()
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const closeDrawer = () => setDrawerOpen(false)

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
      <aside className="hidden lg:block w-(--sidebar-width) shrink-0 sticky top-0 h-screen border-r border-border-subtle bg-surface-card">
        <SidebarContent user={user} pathname={pathname} onNavigate={closeDrawer} />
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
            <SidebarContent user={user} pathname={pathname} onNavigate={closeDrawer} />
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
        </header>

        {user.isGuest && <GuestNotice />}

        {children}
      </div>
    </div>
  )
}
