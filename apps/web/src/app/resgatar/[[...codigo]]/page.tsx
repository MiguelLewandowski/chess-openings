import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { isGuestEmail, normalizeAccessCode } from '@chess-openings/domain'
import { BrandLogo } from '@/components/ui'
import { getSession } from '@/lib/session'
import { getI18n } from '@/i18n/server'
import { RedeemForm } from './RedeemForm'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.access.redeem.pageTitle }
}
export const dynamic = 'force-dynamic'

interface RedeemPageProps {
  // /resgatar?codigo=XXXX is the link creators send; /resgatar/XXXX is where sign-up comes
  // back to (safeNextPath only lets plain paths through, no query string).
  params: Promise<{ codigo?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function RedeemPage({ params, searchParams }: RedeemPageProps) {
  const [{ codigo: segments }, query, session, { t }] = await Promise.all([params, searchParams, getSession(), getI18n()])
  const { redeem } = t.access
  const typed = segments?.[0] ?? (typeof query.codigo === 'string' ? query.codigo : '')
  const code = normalizeAccessCode(decodeURIComponent(typed)) ?? typed

  // A paid course belongs to an account, never to a guest cookie: sign up first, then back here.
  if (!session || isGuestEmail(session.email)) {
    const normalized = normalizeAccessCode(code)
    const back = normalized ? `/resgatar/${normalized}` : '/resgatar'
    redirect(`/register?next=${encodeURIComponent(back)}`)
  }

  return (
    <div className="min-h-screen bg-surface-app flex flex-col items-center justify-center px-4 py-8 sm:p-6">
      <Link href="/profile" className="mb-8 flex items-center gap-2.5 no-underline hover:no-underline">
        <BrandLogo className="h-10" />
      </Link>
      <div className="bg-surface-card border border-border-default rounded-[16px] p-6 sm:p-8 max-w-md w-full shadow-lg">
        <h1 className="font-display font-semibold text-[30px] sm:text-[32px] text-ink-900 mb-1">{redeem.pageTitle}</h1>
        <p className="text-ink-600 text-[15px] mb-6">{redeem.intro}</p>
        <RedeemForm initialCode={code} />
      </div>
    </div>
  )
}
