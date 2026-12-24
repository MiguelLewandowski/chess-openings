'use client'

import { useI18n } from '@/i18n/client'
import { cn } from '@/lib/cn'
import { LinkedText } from './LinkedText'

// Said before the button that creates an account or enters as a guest. The papers open in another
// tab, so what was typed in the form stays.
export function LegalNote({ className }: { className?: string }) {
  const { t } = useI18n()
  const paper = (href: string, label: string) => (
    <a href={href} target="_blank" rel="noopener" className="link-pen">
      {label}
    </a>
  )
  return (
    <p className={cn('text-caption leading-snug text-ink-600', className)}>
      <LinkedText
        text={t.legal.note}
        links={{ terms: paper('/termos', t.legal.links.terms), privacy: paper('/privacidade', t.legal.links.privacy) }}
      />
    </p>
  )
}
