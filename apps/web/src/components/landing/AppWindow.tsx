'use client'

import type { ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { SidebarContent } from '@/components/layout/AppShell'
import { BrandSymbol } from '@/components/ui'
import { useI18n } from '@/i18n/client'

// Nothing pending on the visitor's desk: the menu's counters stay empty.
const NO_DESK = Promise.resolve(null)
const VISITOR = { name: null, email: '', isAdmin: false, isGuest: true }
const noop = () => {}

// The app around the landing's lesson (?hero=b): the walnut rail of the menu (the shell's own
// SidebarContent, on the library's chapter) on a computer, the shell's walnut bar on a phone. The
// frame is a picture of the app, so it is inert; only the lesson inside it plays.
export function AppWindow({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useI18n()
  return (
    // overflow-clip, not hidden: a hidden overflow is a scroll container, and the lesson's action bar,
    // sticky at the bottom of the screen on a phone, would stick inside the window instead.
    // On a phone the window takes the whole width, so the board does too.
    <div role="group" aria-label={label} className="flex overflow-clip -mx-4 sm:mx-0 border-y sm:border sm:rounded-[12px] border-border-strong bg-surface-app shadow-(--shadow-board)">
      <aside inert className="wood-side hidden lg:block w-18 shrink-0">
        <SidebarContent user={VISITOR} today={null} pathname="/lessons/demo" onNavigate={noop} desk={NO_DESK} collapsed />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {/* The shell's phone bar (AppShell), drawn here without its drawer. */}
        <div inert className="wood-bar lg:hidden flex h-14 items-center gap-2.5 pl-3 pr-2">
          <span className="flex h-11 w-11 items-center justify-center">
            <BrandSymbol tone="wood" className="h-9 w-9" label="" />
          </span>
          <p className="min-w-0 flex-1 truncate font-display text-[18px] italic leading-tight">{t.common.nav.openings}</p>
          <span className="flex h-11 w-11 items-center justify-center text-brass-light">
            <Menu aria-hidden className="h-5 w-5" strokeWidth={1.6} />
          </span>
        </div>
        <div className="p-2 sm:p-4">{children}</div>
      </div>
    </div>
  )
}
