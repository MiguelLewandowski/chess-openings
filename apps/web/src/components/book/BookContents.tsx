import type { Language } from '@chess-openings/domain'
import { MoveText } from '@/components/chess/MoveText'
import { NotebookSheet } from '@/components/notebook'
import type { IndexGroup, IndexRow } from '@/lib/course-index'
import { branchToLanguage } from '@/lib/notation-words'
import { cn } from '@/lib/cn'
import type { Messages } from '@/i18n/messages'

/** The book's table of contents, as printed: every lesson by its name, grouped by the opponent's reply. */
export function BookContents({ groups, language, t }: { groups: IndexGroup[]; language: Language; t: Messages['openings'] }) {
  const branched = !(groups.length === 1 && groups[0].branch === null)
  const closed = groups.some((group) => group.rows.some((row) => row.state === 'paywalled'))
  return (
    // The top padding keeps the text on the ruling: the sheet's own, from sm:, drops it between the lines.
    <NotebookSheet as="section" className="sm:pt-7">
      <h2 className="font-display text-title font-medium leading-[72px] text-ink-900">{t.course.index}</h2>
      <div className={cn(branched && 'gap-x-14 lg:columns-2')}>
        {groups.map((group) => (
          <Branch key={group.branch ?? 'main'} group={group} branched={branched} language={language} t={t} />
        ))}
      </div>
      {closed && <p className="mt-9 text-body text-ink-600">{t.course.paywalledNote}</p>}
    </NotebookSheet>
  )
}

function Branch({ group, branched, language, t }: { group: IndexGroup; branched: boolean; language: Language; t: Messages['openings'] }) {
  return (
    <div className={cn(branched && 'break-inside-avoid pb-9')}>
      {branched && (
        <h3 className="font-display text-sub font-semibold leading-9 text-ink-900">
          {group.branch ? (
            <>
              {t.track.against}{' '}
              <span className="moves">
                <MoveText text={branchToLanguage(group.branch, language)} language={language} />
              </span>
            </>
          ) : (
            t.track.mainLine
          )}
          {group.name && (
            <span lang={language} className="font-normal italic">
              {', '}
              {group.name}
            </span>
          )}
        </h3>
      )}
      <ol>
        {group.rows.map((row) => (
          <Row key={row.id} row={row} language={language} trap={t.track.trap} />
        ))}
      </ol>
    </div>
  )
}

function Row({ row, language, trap }: { row: IndexRow; language: Language; trap: string }) {
  return (
    <li className={cn('grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 text-body leading-9', row.state === 'paywalled' ? 'text-ink-500' : 'text-ink-900')}>
      <span aria-hidden className="text-right tabular-nums text-ink-500">
        {row.number}
      </span>
      <span lang={language} className="min-w-0">
        <span className={cn('font-display', row.titleIsMoves && 'moves')}>
          <MoveText text={row.title} language={language} />
        </span>
        {row.trap && <span className="ml-2 text-warning-strong">{trap}</span>}
      </span>
    </li>
  )
}
