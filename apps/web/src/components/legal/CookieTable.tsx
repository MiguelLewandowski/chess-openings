import type { LegalPages } from '@/i18n/legal-pages'
import { SITE_COOKIES } from '@/lib/site-cookies'

// On a phone each cookie is a short block instead of a three-column row.
export function CookieTable({ t }: { t: LegalPages['privacy']['cookies'] }) {
  return (
    <table className="w-full border-collapse text-left max-sm:block">
      <thead className="max-sm:sr-only">
        <tr className="border-b border-border-default text-ink-900">
          <th scope="col" className="w-48 py-2 pr-4 font-semibold">{t.name}</th>
          <th scope="col" className="py-2 pr-4 font-semibold">{t.use}</th>
          <th scope="col" className="w-40 py-2 font-semibold">{t.life}</th>
        </tr>
      </thead>
      <tbody className="max-sm:block">
        {SITE_COOKIES.map((cookie) => (
          <tr key={cookie.name} className="border-b border-border-subtle align-top max-sm:block max-sm:py-2">
            <th scope="row" className="whitespace-nowrap py-2 pr-4 font-mono text-caption font-normal text-ink-900 max-sm:block max-sm:py-0">{cookie.name}</th>
            <td className="py-2 pr-4 max-sm:block max-sm:py-0">{t.uses[cookie.use]}</td>
            <td className="py-2 text-ink-600 max-sm:block max-sm:py-0">{t.lives[cookie.life]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
