import Link from 'next/link'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { MessageSheet } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { getI18n } from '@/i18n/server'
import { getSession } from '@/lib/session'
import { notFoundHome } from '@/lib/account'

// A broken link (an old e-mail, a lesson taken down) must lead somewhere that works for whoever
// opened it: the dashboard needs a session, so anyone without one goes to the landing page.
export default async function NotFound() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()])
  const home = notFoundHome(Boolean(session))
  return (
    <div className="flex min-h-dvh flex-col bg-surface-app">
      <PublicHeader homeLabel={t.home.header.home} />
      <MessageSheet title={t.errors.notFound.title} detail={t.errors.notFound.description}>
        <Link href={home} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-fit sm:min-w-[260px]' })}>
          {home === '/painel' ? t.errors.notFound.toDashboard : t.errors.notFound.toHome}
        </Link>
      </MessageSheet>
    </div>
  )
}
