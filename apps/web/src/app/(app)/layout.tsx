import { cookies, headers } from 'next/headers'
import localFont from 'next/font/local'
import { notFound, redirect, unstable_rethrow } from 'next/navigation'
import { isGuestEmail } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { apiClient } from '@/lib/api-client'
import AppShell from '@/components/layout/AppShell'
import { loginPathFor } from '@/lib/safe-next-path'
import { loadArrival } from '@/lib/load-arrival'
import { getLocale } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { PATHNAME_HEADER } from '@/lib/request-path'
import { SIDEBAR_COOKIE, parseSidebarCollapsed } from '@/lib/sidebar-preference'
import { BOARD_SIZE_COOKIE, parseBoardSize } from '@/lib/board-size'
import { BoardSizeScope } from '@/components/chess/BoardSizeScope'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { deskSummary, type DeskSummary } from '@/lib/shell-desk'

// Small capitals of the shell (chapter numerals, the drawer's labels), identity 6. Only the logged-in
// screens load it: the public pages use EB Garamond's own small capitals, so the landing never
// fetches a second face (fetching it while the hero painted cost about 10% of the phone's LCP).
// Cormorant SC has no variable cut; the 600 weight is shipped, cut to latin (15 KB).
const cormorantSc = localFont({
  src: '../../fonts/cormorant-sc/CormorantSC-latin-600.woff2',
  weight: '600',
  style: 'normal',
  variable: '--font-cormorant-sc',
  display: 'swap',
  preload: false,
})

type Session = NonNullable<Awaited<ReturnType<typeof getSession>>>

// The drawer of the menu ("Na mesa hoje") and the count of pending reviews. Not awaited: the shell
// draws at once and these stream in. Without the API the drawer simply shows less.
async function loadDesk(session: Session): Promise<DeskSummary | null> {
  try {
    const [profile, cookieStore] = await Promise.all([apiClient.progress.profile(session.apiToken), cookies()])
    const reviewed = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId)
    return deskSummary({
      dueCount: profile.reviews.due,
      reviewedToday: reviewed.length,
      streak: profile.streak,
      xp: profile.xp,
      level: profile.level,
    })
  } catch {
    return null
  }
}

// A course or lesson that does not exist is a 404 for everyone, not a sign-in page. The language
// goes in the address because a link-preview robot keeps no cookie: without it, the preview of
// /en/openings/... would come in Portuguese.
async function sendToLogin(): Promise<never> {
  const pathname = (await headers()).get(PATHNAME_HEADER) ?? ''
  if ((await loadArrival(pathname))?.missing) notFound()
  redirect(localizedPath(loginPathFor(pathname), await getLocale()))
}

// Every page here is per user, so none can be prerendered at build time. Declaring it keeps
// `next build` from trying (and calling the API, whose address only exists at runtime).
export const dynamic = 'force-dynamic'

// Every route in this group requires a session, so the check lives here once instead of
// being repeated (or forgotten) in each page.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session) return sendToLogin()

  // The cookie lets the server draw the sidebar at the width the student left it, with no jump.
  const cookieStore = await cookies()
  const sidebarCollapsed = parseSidebarCollapsed(cookieStore.get(SIDEBAR_COOKIE)?.value) ?? false
  // Same for the board size the student chose with the handle at the board's corner.
  const boardSize = parseBoardSize(cookieStore.get(BOARD_SIZE_COOKIE)?.value)
  // One small row from the API; the shell works without it if the API stumbles.
  const today = await apiClient.progress.today(session.apiToken).catch((error: unknown) => {
    unstable_rethrow(error)
    return null
  })

  return (
    // `contents`: the wrapper only carries the font variable and the board size; the shell keeps
    // the body's layout.
    <BoardSizeScope initial={boardSize} className={cormorantSc.variable}>
    <AppShell
      user={{ name: session.name ?? null, email: session.email, isAdmin: session.role === 'ADMIN', isGuest: isGuestEmail(session.email) }}
      today={today}
      initialCollapsed={sidebarCollapsed}
      desk={loadDesk(session)}
    >
      {children}
    </AppShell>
    </BoardSizeScope>
  )
}
