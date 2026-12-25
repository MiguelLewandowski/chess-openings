import { cookies, headers } from 'next/headers'
import localFont from 'next/font/local'
import { notFound, redirect, unstable_rethrow } from 'next/navigation'
import { isGuestEmail, type ShellSummary } from '@chess-openings/domain'
import { getSession } from '@/lib/session'
import { apiClient } from '@/lib/api-client'
import AppShell from '@/components/layout/AppShell'
import { loginPathFor } from '@/lib/safe-next-path'
import { loadArrival } from '@/lib/load-arrival'
import { ClientMessages } from '@/i18n/ClientMessages'
import { getLocale } from '@/i18n/server'
import { localizedPath } from '@/i18n/negotiate'
import { PATHNAME_HEADER } from '@/lib/request-path'
import { SIDEBAR_COOKIE, parseSidebarCollapsed } from '@/lib/sidebar-preference'
import { BOARD_SIZE_COOKIE, parseBoardSize } from '@/lib/board-size'
import { BoardSizeScope } from '@/components/chess/BoardSizeScope'
import { REVIEWED_TODAY_COOKIE, parseReviewedToday } from '@/lib/review-session'
import { reviewsToday } from '@/lib/today-plan'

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

// The one number of the menu: the cards of today's session, counted like the dashboard counts them.
// Without the API there is simply no number.
async function loadCards(today: ShellSummary | null, userId: string): Promise<number> {
  if (!today) return 0
  const reviewed = parseReviewedToday((await cookies()).get(REVIEWED_TODAY_COOKIE)?.value, userId)
  return reviewsToday({ lessons: today.due, ownMoves: today.ownMovesDue ?? 0 }, reviewed.length, today.lastStudyDate)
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
  // One small answer from the API, never the profile; the shell works without it if the API stumbles.
  const today = await apiClient.progress.today(session.apiToken).catch((error: unknown) => {
    unstable_rethrow(error)
    return null
  })

  return (
    // `contents`: the wrapper only carries the font variable and the board size; the shell keeps
    // the body's layout.
    <ClientMessages areas={['access', 'habit']}>
    <BoardSizeScope initial={boardSize} className={cormorantSc.variable}>
    <AppShell
      user={{ name: session.name ?? null, email: session.email, isAdmin: session.role === 'ADMIN', isGuest: isGuestEmail(session.email) }}
      initialCollapsed={sidebarCollapsed}
      cards={loadCards(today, session.userId)}
      repertoireOpen={today?.repertoireOpen ?? false}
    >
      {children}
    </AppShell>
    </BoardSizeScope>
    </ClientMessages>
  )
}
