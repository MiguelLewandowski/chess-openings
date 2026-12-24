import type { ReactNode } from 'react'
import Link from 'next/link'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { format, formatDate } from '@/i18n/format'
import { LEGAL_PAGES, LEGAL_UPDATED, type LegalSections } from '@/i18n/legal-pages'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { CONTACT_EMAIL, contactMail } from '@/lib/contact'
import { LegalLinks } from './LegalLinks'
import { LinkedText } from './LinkedText'

const LINK = 'underline underline-offset-2 text-ink-900 hover:text-act'

// Privacy and terms: plain reading, on the same page as the licences.
export function LegalPage({
  title,
  sections,
  extra = {},
  locale,
  t,
}: {
  title: string
  sections: LegalSections
  // What a section shows after its text, by the section's address.
  extra?: Record<string, ReactNode>
  locale: Locale
  t: Messages
}) {
  const links = {
    contact: <a className={LINK} href={contactMail()}>{CONTACT_EMAIL}</a>,
    privacy: <Link className={LINK} href="/privacidade">{t.legal.links.privacy}</Link>,
    profile: <Link className={LINK} href="/profile">{t.profile.meta.title.toLowerCase()}</Link>,
    licenses: <Link className={LINK} href="/licencas">{t.licenses.title}</Link>,
  }
  return (
    <div className="min-h-dvh bg-surface-app font-body">
      <PublicHeader homeLabel={t.licenses.back} />
      <main className="mx-auto flex max-w-2xl flex-col gap-8 px-4 py-10 text-body text-ink-800 sm:px-6 sm:py-14">
        <header className="flex flex-col gap-2">
          <h1 className="font-display text-title font-semibold text-ink-900 sm:text-display">{title}</h1>
          <p className="text-caption text-ink-600">
            {format(LEGAL_PAGES[locale].updated, { date: formatDate(locale, LEGAL_UPDATED, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) })}
          </p>
        </header>
        {Object.entries(sections).map(([id, section]) => (
          <section key={id} id={id} aria-labelledby={`${id}-titulo`} className="flex scroll-mt-6 flex-col gap-3">
            <h2 id={`${id}-titulo`} className="font-display text-sub font-semibold text-ink-900">{section.title}</h2>
            {section.text.map((paragraph) => (
              <p key={paragraph}>
                <LinkedText text={paragraph} links={links} />
              </p>
            ))}
            {section.items && (
              <ul className="flex flex-col gap-3">
                {section.items.map((item) => (
                  <li key={item.name}>
                    <strong className="font-semibold text-ink-900">{item.name}:</strong> <LinkedText text={item.text} links={links} />
                  </li>
                ))}
              </ul>
            )}
            {extra[id]}
          </section>
        ))}
        <footer className="border-t border-border-subtle pt-4">
          <LegalLinks t={t} />
        </footer>
      </main>
    </div>
  )
}
