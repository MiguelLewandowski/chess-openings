import Link from 'next/link'
import type { Messages } from '@/i18n/messages'
import { cn } from '@/lib/cn'

// The house's papers, at the foot of the public pages and of the profile.
export function LegalLinks({ t, className }: { t: Messages; className?: string }) {
  const link = 'inline-block py-1 underline underline-offset-2 hover:text-ink-900'
  return (
    <nav aria-label={t.legal.links.label} className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-600', className)}>
      <Link href="/privacidade" className={link}>{t.legal.links.privacy}</Link>
      <Link href="/termos" className={link}>{t.legal.links.terms}</Link>
      <Link href="/licencas" className={link}>{t.licenses.title}</Link>
    </nav>
  )
}
