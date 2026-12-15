import Link from 'next/link'
import { BrandLogo, EmptyState, buttonClasses } from '@/components/ui'
import { getI18n } from '@/i18n/server'
import { getSession } from '@/lib/session'
import { notFoundHome } from '@/lib/account'

// A broken link (an old e-mail, a lesson taken down) must lead somewhere that works for whoever
// opened it: the dashboard needs a session, so anyone without one goes to the landing page.
export default async function NotFound() {
  const [{ t }, session] = await Promise.all([getI18n(), getSession()])
  const home = notFoundHome(Boolean(session))
  return (
    <div className="flex-1 min-h-[60vh] flex flex-col items-center justify-center gap-7 px-4 py-10">
      <Link href="/" className="no-underline hover:no-underline">
        <BrandLogo className="h-9" />
      </Link>
      <div className="w-full max-w-lg rounded-[2px] bg-surface-card shadow-(--shadow-paper)">
      <EmptyState
        className="py-9! sm:px-8"
        title={t.errors.notFound.title}
        description={t.errors.notFound.description}
        action={
          <Link href={home} className={buttonClasses()}>
            {home === '/painel' ? t.errors.notFound.toDashboard : t.errors.notFound.toHome}
          </Link>
        }
      />
      </div>
    </div>
  )
}
