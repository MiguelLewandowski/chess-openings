import { cookies, headers } from 'next/headers'
import { redirect, unstable_rethrow } from 'next/navigation'
import { isGuestEmail } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { apiClient } from '@/lib/api-client'
import AppShell from '@/components/layout/AppShell'
import { loginPathFor } from '@/lib/safe-next-path'
import { PATHNAME_HEADER } from '@/lib/request-path'
import { SIDEBAR_COOKIE, parseSidebarCollapsed } from '@/lib/sidebar-preference'

// Every page here is per user, so none can be prerendered at build time. Declaring it keeps
// `next build` from trying (and calling the API, whose address only exists at runtime).
export const dynamic = 'force-dynamic'

// Every route in this group requires a session, so the check lives here once instead of
// being repeated (or forgotten) in each page.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) redirect(loginPathFor((await headers()).get(PATHNAME_HEADER)))

  // The cookie lets the server draw the sidebar at the width the student left it, with no jump.
  const sidebarCollapsed = parseSidebarCollapsed((await cookies()).get(SIDEBAR_COOKIE)?.value) ?? false
  // One small row from the API; the shell works without it if the API stumbles.
  const today = await apiClient.progress.today(session.apiToken).catch((error: unknown) => {
    unstable_rethrow(error)
    return null
  })

  return (
    <AppShell
      user={{ name: session.name ?? null, email: session.email, isAdmin: session.role === 'ADMIN', isGuest: isGuestEmail(session.email) }}
      today={today}
      initialCollapsed={sidebarCollapsed}
    >
      {children}
    </AppShell>
  )
}
