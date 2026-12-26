import type { ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { Language } from '@chess-openings/domain'
import { MoveText } from '@/components/chess/MoveText'
import { NotebookSheet } from '@/components/notebook'
import { cn } from '@/lib/cn'
import { frequencyWords } from '@/lib/course-facts'
import { indexParts, type IndexGroup, type IndexRow } from '@/lib/course-index'
import { branchToLanguage } from '@/lib/notation-words'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

type Opens = 'none' | 'link' | 'submit'

/**
 * The book's table of contents, with and without an account: a chapter for each reply of the
 * opponent, how often it is played, and the lessons by name. A course with more than its lines has a
 * chapter for each of its parts, and the replies are inside the lines. Only the chapter one is in is
 * open.
 */
export function BookContents({
  groups,
  language,
  locale,
  student = false,
  rows: opens = student ? 'link' : 'none',
  t,
  foot,
  aside,
}: {
  groups: IndexGroup[]
  language: Language
  locale: Locale
  // The lessons open from here, each with what the student did of it.
  student?: boolean
  // How a lesson opens from its line: not at all, by its address or, inside a form, as the button
  // that sends its id (`lesson`).
  rows?: Opens
  t: Messages
  // What opens the closed lessons, under the last one.
  foot?: ReactNode
  // Beside the index (the student's notes).
  aside?: ReactNode
}) {
  const parts = indexParts(groups)
  const branched = !(groups.length === 1 && groups[0].branch === null)
  // Only next to a closed lesson is it worth saying that one is free.
  const sample = groups.some((group) => group.rows.some((row) => row.state === 'paywalled'))
  const at = groups.find((group) => group.rows.some((row) => row.state === 'current')) ?? groups.find((group) => group.done > 0) ?? groups[0]
  const rows = (group: IndexGroup) => (
    <ol>
      {group.rows.map((row) => (
        <Row key={row.id} row={row} language={language} locale={locale} student={student} opens={opens} sample={sample} t={t} />
      ))}
    </ol>
  )
  const chapter = (group: IndexGroup, heading: ReactNode) => (
    <details key={`${group.part}-${group.branch}`} open={group === at} className="group/chapter">
      <summary className="grid cursor-pointer list-none items-baseline grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 rounded-[4px] leading-9 focus-visible:shadow-focus focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="ml-auto h-4 w-4 self-start mt-2.5 text-ink-500 transition-transform duration-150 group-open/chapter:rotate-90 motion-reduce:transition-none" />
        {heading}
        <span className="text-body leading-none text-ink-600">
          {student && group.done > 0
            ? format(t.openings.track.branchDoneOf, { done: group.done, total: group.total })
            : plural(locale, group.total, t.openings.track.lessons)}
        </span>
      </summary>
      <div className="pb-9">{rows(group)}</div>
    </details>
  )
  return (
    // The text is written on the rules: this top padding leaves each baseline a pixel above its rule, and
    // everything on the sheet, the notes included, takes whole lines of 36px.
    <NotebookSheet as="section" className="pt-8">
      <div className={cn('grid grid-cols-1 gap-x-12 gap-y-9', Boolean(aside) && 'lg:grid-cols-[minmax(0,1fr)_300px]')}>
        <div className="min-w-0">
          <h2 id="indice" className="scroll-mt-6 font-display text-title pb-11 font-medium leading-7 text-ink-900">{t.openings.course.index}</h2>
          {parts
            ? parts.map(({ part, groups: inside }) =>
                inside.length === 1 && inside[0].branch === null ? (
                  chapter(inside[0], <h3 className={cn(HEADING, 'text-ink-900')}>{t.openings.track.parts[part]}</h3>)
                ) : (
                  <section key={part} aria-labelledby={`parte-${part}`}>
                    <h3 id={`parte-${part}`} className={cn(HEADING, 'pl-10 text-ink-900')}>
                      {t.openings.track.parts[part]}
                    </h3>
                    <div className="sm:pl-10">{inside.map((group) => chapter(group, <Chapter as="h4" group={group} language={language} t={t} />))}</div>
                  </section>
                ),
              )
            : groups.map((group) => (branched ? chapter(group, <Chapter group={group} language={language} t={t} />) : <div key="main">{rows(group)}</div>))}
          {foot && <p className="mt-9 text-body leading-9 text-ink-700">{foot}</p>}
        </div>
        {aside}
      </div>
    </NotebookSheet>
  )
}

const HEADING = 'min-w-0 font-display text-sub font-semibold leading-9'

function Chapter({ as: Heading = 'h3', group, language, t }: { as?: 'h3' | 'h4'; group: IndexGroup; language: Language; t: Messages }) {
  const often = frequencyWords(group.percent, t.book.frequency)
  return (
    <Heading className={HEADING}>
      <span className="text-ink-900">
        {group.branch ? (
          <>
            {t.openings.track.against}{' '}
            <span className="moves">
              <MoveText text={branchToLanguage(group.branch, language)} language={language} />
            </span>
          </>
        ) : (
          t.openings.track.mainLine
        )}
      </span>
      {group.name && (
        <span lang={language} className="font-normal italic text-ink-900">
          {', '}
          {group.name}
        </span>
      )}
      {often && <span className="ml-3 font-body text-body font-normal leading-none text-ink-600 max-sm:ml-0 max-sm:block max-sm:leading-9">{often}</span>}
    </Heading>
  )
}

function Row({ row, language, locale, student, opens, sample, t }: { row: IndexRow; language: Language; locale: Locale; student: boolean; opens: Opens; sample: boolean; t: Messages }) {
  const shut = row.state === 'paywalled' || (student && row.state === 'locked')
  const current = row.state === 'current'
  const line = cn('grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 text-body leading-9', shut ? 'text-ink-500' : 'text-ink-900')
  const body = (
    <>
      <span aria-hidden className="text-right tabular-nums text-ink-500">
        {row.number}
      </span>
      <span lang={language} className="min-w-0">
        <span className={cn('font-display', row.titleIsMoves && 'moves', current && 'nb-highlight font-semibold', opens !== 'none' && !shut && 'transition-colors group-hover:text-accent')}>
          <MoveText text={row.title} language={language} />
        </span>
        {row.trap && <span className={cn('ml-2', !shut && 'text-warning-strong')}>{t.openings.track.trap}</span>}
        {row.titleIsMoves && row.moves && <span className="ml-2 text-ink-600">{row.moves}</span>}
      </span>
      {(student || sample || row.optional) && <State row={row} sample={sample} locale={locale} t={t} />}
    </>
  )
  const button = cn(line, 'group rounded-[4px] focus-visible:shadow-focus focus-visible:outline-none')
  if (opens === 'submit' && !shut) {
    return (
      <li>
        <button type="submit" name="lesson" value={row.id} className={cn(button, 'w-full cursor-pointer text-left')}>
          {body}
        </button>
      </li>
    )
  }
  return (
    <li>
      {opens === 'link' && !shut ? (
        <Link
          href={`/lessons/${row.id}`}
          prefetch={false}
          aria-current={current ? 'step' : undefined}
          className={button}
        >
          {body}
        </Link>
      ) : (
        <div className={line}>{body}</div>
      )}
    </li>
  )
}

const WHY = 'font-display italic max-sm:col-start-2'

// The end of a lesson's line: the day it comes back, or what opens it.
function State({ row, sample, locale, t }: { row: IndexRow; sample: boolean; locale: Locale; t: Messages }) {
  const { course, track } = t.openings
  if (row.state === 'done') {
    if (row.back) return <span className="font-display italic text-pen">{row.back}</span>
    return (
      <span className="font-display text-pen">
        <span aria-hidden>✓</span>
        <span className="sr-only">{course.doneLabel}</span>
      </span>
    )
  }
  if (sample && (row.state === 'current' || row.state === 'open')) return <span className="font-display font-semibold text-accent">{course.free}</span>
  if (row.optional && row.state === 'open') return <span className="font-display italic text-ink-600">{course.optional}</span>
  if (row.state === 'current') return <span className="font-display italic text-margin-ink">{course.here}</span>
  if (row.state === 'paywalled') return row.firstShut ? <span className={WHY}>{course.paywalled}</span> : <span className="sr-only">{track.paywalled}</span>
  if (row.state !== 'locked' || row.opensAfter === null) return null
  // Said once a chapter: under it every lesson waits for the one before.
  const why = format(course.opensAfter, { number: row.opensAfter.toLocaleString(locale) })
  return <span className={row.firstShut ? WHY : 'sr-only'}>{why}</span>
}
