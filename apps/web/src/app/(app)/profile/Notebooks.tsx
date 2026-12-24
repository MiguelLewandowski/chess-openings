import Link from 'next/link'
import type { Notebook } from '@chess-openings/domain'
import { PawnCount } from '@/components/book/PawnCount'
import { PawnBoard } from '@/components/ui'
import { cn } from '@/lib/cn'
import { courseName } from '@/lib/course-name'
import { plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

const SHOWN = 3

// The other notebooks, small, under the one the page opens on.
export function Notebooks({ notebooks, locale, t }: { notebooks: Notebook[]; locale: Locale; t: Messages }) {
  if (notebooks.length === 0) return null
  const hidden = notebooks.length - SHOWN
  return (
    <div className="mt-9">
      <ul className={cn(notebooks.length > 1 && 'grid grid-cols-2 gap-x-6 gap-y-4 sm:gap-x-10 lg:grid-cols-3')}>
        {notebooks.slice(0, SHOWN).map((notebook) => (
          // A lone one has its words beside it, not under it.
          <li key={notebook.openingId} className={cn('nb-clear min-w-0', notebooks.length === 1 && 'flex items-center gap-5')}>
            <PawnBoard notebook={{ ...notebook, name: courseName(notebook.name) }} t={t.pawn} locale={locale} square={16} numbers={false} className={cn(notebooks.length === 1 && 'max-sm:basis-1/2')} />
            <div className="min-w-0 flex-1">
              <Link href={`/openings/${notebook.slug}`} lang={notebook.language} className="block py-1.5 font-display text-[18px] font-semibold leading-6 text-ink-900 hover:text-accent">
                {courseName(notebook.name)}
              </Link>
              <PawnCount count={notebook.count} t={t.pawn.count} locale={locale} className="-mt-1 text-body text-ink-700" />
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 && <Link href="/openings" className="link-pen text-body leading-9">{plural(locale, hidden, t.profile.notebooks.all)}</Link>}
    </div>
  )
}
