import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { type Language, type OpeningDetail } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { BookCover, MarginLabel, NotebookSheet, PencilProgress, Taped } from '@/components/notebook'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MoveText } from '@/components/chess/MoveText'
import { BuyCourse } from '@/components/course/BuyCourse'
import { CourseAuthor } from '@/components/course/CourseAuthor'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { UnlockCourse } from '@/components/UnlockCourse'
import { EmptyState, buttonClasses } from '@/components/ui'
import { clothFor, isOpeningBook } from '@/lib/bookshelf'
import { cn } from '@/lib/cn'
import { COURSE_LANGUAGE_BADGE, type CourseCover } from '@/lib/course-cover'
import { courseAction, courseIndex, notebookNotes, type CourseAction, type IndexGroup, type IndexRow, type NotebookNote } from '@/lib/course-index'
import { paywalledLessonIds, unlockSample } from '@/lib/course-access'
import { courseName } from '@/lib/course-name'
import { branchToLanguage } from '@/lib/notation-words'
import { percent } from '@/lib/profile'
import { openingGameHref } from '@/lib/sparring'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { PathBar } from './PathChoice'

type T = Messages['openings']['course']
type TrackT = Messages['openings']['track']

// The course page as the student's notebook: the book's cover and the one next step on top; the
// index on ruled paper; beside it (below, on a phone) the plans of the lessons already done.
export function CourseNotebook({
  opening,
  cover,
  due,
  canRedeem,
  interfaceLocale,
  locale,
  messages,
  nav,
}: {
  opening: OpeningDetail
  cover: CourseCover | null
  // The student's due reviews (every course); empty for a visitor.
  due: DueReview[]
  canRedeem: boolean
  interfaceLocale: Locale
  // The course's language: the whole screen speaks it.
  locale: Locale
  messages: Messages
  // The interface's messages: the way back to the library belongs to the app, not to the book.
  nav: Messages
}) {
  const t = messages.openings.course
  const track = messages.openings.track
  const paywalled = paywalledLessonIds(opening)
  const groups = courseIndex({
    branches: opening.track.branches,
    nextLessonId: opening.track.nextLessonId,
    paywalled,
    openingName: opening.name,
    tutorial: opening.isTutorial,
  })
  const rows = groups.flatMap((g) => g.rows)
  const total = rows.length
  const done = rows.filter((r) => r.state === 'done').length
  const action = courseAction(groups, due)
  const name = courseName(opening.name)
  const playHref = openingGameHref(opening.slug)
  // A course without branches (one null branch) has no branch headings.
  const branched = !(groups.length === 1 && groups[0].branch === null)

  return (
    <div className="flex-1 px-2 py-3 sm:px-6 sm:py-8 lg:px-8 2xl:px-10">
      <div className="mx-auto max-w-[1180px]">
        <Link
          href="/openings"
          lang={interfaceLocale}
          className="inline-flex items-center gap-1 px-2 -ml-1 h-9 rounded-full text-caption font-medium text-ink-600 hover:text-ink-900 hover:bg-surface-sunken transition-colors"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden />
          {nav.openings.track.backToCatalog}
        </Link>

        <header className="mt-3 sm:mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 sm:gap-x-10 gap-y-5 items-start sm:items-end px-2 sm:px-0">
          <BookCover
            name={name}
            language={opening.language}
            cloth={clothFor(opening)}
            side={opening.isTutorial || !cover ? null : t.side[cover.player]}
            badge={opening.language === interfaceLocale ? null : COURSE_LANGUAGE_BADGE[opening.language]}
            board={
              cover && {
                fen: cover.fen,
                orientation: cover.player,
                label: opening.isTutorial ? t.tutorial : format(t.coverBoard, { moves: cover.moves }),
              }
            }
            lessons={plural(locale, total, track.lessons)}
            className="row-span-2 sm:row-span-1"
          />
          <div className="min-w-0">
            {/* The cover already says which side the book is for; only the tutorial is named here. */}
            {opening.isTutorial && <p className="nb-ink text-caption sm:text-sub leading-snug">{t.tutorial}</p>}
            <h1 className="mt-0.5 font-display font-medium text-title sm:text-display leading-[1.08] tracking-[-0.02em] text-ink-900 [overflow-wrap:anywhere]">
              <span lang={opening.language}>{name}</span>
            </h1>
            {cover && !opening.isTutorial && (
              <p className="moves italic mt-1 sm:mt-2 text-caption sm:text-body text-ink-600 leading-relaxed">
                <MoveText text={cover.moves} language={opening.language} />
              </p>
            )}
            {total > 0 && (
              <div className="mt-3 sm:mt-5 flex items-center gap-3 max-w-[420px]">
                <PencilProgress value={percent(done, total)} label={t.progressLabel} className="flex-1" />
                <span className="text-caption sm:text-caption font-semibold text-ink-600 whitespace-nowrap">
                  {format(t.progress, { done: formatNumber(locale, done), total: formatNumber(locale, total) })}
                </span>
              </div>
            )}
          </div>
          {total > 0 && (
            <div className="col-span-2 sm:col-span-1 sm:col-start-2">
              <MainAction action={action} language={opening.language} locale={locale} t={t} />
              {playHref && (
                // A plain link: the address is a redirect made on the server, not a page of the app.
                <a href={playHref} className={buttonClasses({ variant: 'secondary', size: 'lg', className: 'mt-3 w-full sm:w-auto' })}>
                  {messages.chess.sparring.playOpening}
                </a>
              )}
            </div>
          )}
        </header>

        {opening.access.status === 'DRAFT' && (
          <p lang={interfaceLocale} className="mt-5 border-l-2 border-accent px-4 py-1 text-body text-ink-700">
            {nav.courses.notice}
          </p>
        )}

        {opening.paths.length > 1 && (
          <div className="mt-6">
            <PathBar opening={opening} t={messages.openings} />
          </div>
        )}

        {paywalled.size > 0 ? (
          <div id="desbloquear" className="mt-6 scroll-mt-6">
            <UnlockCourse
              description={unlockSample(messages.access.unlock, total - paywalled.size, total)}
              canRedeem={canRedeem}
              offer={opening.offer}
              place="curso"
              includes={opening.offer?.buyUrl ? [plural(locale, total, messages.access.buy.lessons), messages.access.buy.reviews] : []}
            />
          </div>
        ) : (
          // The draft opens whole for the author, who still has to see how it will be sold.
          opening.access.status === 'DRAFT' && <BuyCourse offer={opening.offer} place="curso" t={messages.access.buy} className="mt-6" />
        )}

        <CourseAuthor author={opening.offer?.author ?? null} language={opening.language} t={messages.access.author} className="mt-8 px-2 sm:px-0" />

        {total === 0 ? (
          <EmptyState className="mt-8" title={track.emptyTitle} description={track.emptyDescription} />
        ) : (
          <NotebookSheet className="mt-6 sm:mt-8">
            {/* The tutorial's lessons teach the moves, not plans: no notes column. */}
            <div className={cn('grid grid-cols-1 gap-x-12 gap-y-10', !opening.isTutorial && 'lg:grid-cols-[minmax(0,1fr)_320px]')}>
              <section aria-labelledby="indice" className="min-w-0">
                <h2 id="indice" className="font-display font-medium text-title sm:text-title leading-[72px] text-ink-900">
                  {t.index}
                </h2>
                {groups.map((group) => (
                  <IndexBlock key={group.branch ?? 'main'} group={group} branched={branched} language={opening.language} locale={locale} t={t} track={track} />
                ))}
                {paywalled.size > 0 && <p className="mt-4 text-caption text-ink-500">{t.paywalledNote}</p>}
              </section>
              {!opening.isTutorial && <Notes opening={opening} groups={groups} orientation={cover?.player ?? 'white'} locale={locale} t={t} />}
            </div>
          </NotebookSheet>
        )}
        <CourseColophon
          course={name}
          byHouse={!opening.offer?.author}
          opening={isOpeningBook({ isTutorial: opening.isTutorial, startFen: opening.cover?.initialFen ?? null, side: cover?.player ?? null })}
          t={messages.legal}
          className="mt-6 px-2 sm:px-0"
        />
      </div>
    </div>
  )
}

function MainAction({ action, language, locale, t }: { action: CourseAction; language: Language; locale: Locale; t: T }) {
  if (action.kind === 'finished') return <p className="nb-ink text-body sm:text-sub leading-snug max-w-[520px]">{t.finished}</p>

  if (action.kind === 'review') {
    return (
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-5 gap-y-2">
        <Link href={action.href} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
          {plural(locale, action.count, t.review)}
        </Link>
        {action.next && (
          <Link href={`/lessons/${action.next.id}`} className="self-center sm:self-auto text-caption font-semibold text-accent hover:underline underline-offset-4">
            {format(t.orContinue, { number: formatNumber(locale, action.next.number) })}
          </Link>
        )}
      </div>
    )
  }

  const { row } = action
  const label =
    action.kind === 'unlock' ? t.unlock : format(action.kind === 'start' ? t.start : t.continue, { number: formatNumber(locale, row.number) })
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-x-5 gap-y-2">
      <Link href={action.kind === 'unlock' ? '#desbloquear' : `/lessons/${row.id}`} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
        {label}
      </Link>
      {action.kind !== 'unlock' && (
        <p lang={language} className="text-caption text-ink-600 text-center sm:text-left">
          <MoveText text={row.label} language={language} />
        </p>
      )}
    </div>
  )
}

function IndexBlock({ group, branched, language, locale, t, track }: { group: IndexGroup; branched: boolean; language: Language; locale: Locale; t: T; track: TrackT }) {
  // The branch label comes in Portuguese notation: written in the course's letters.
  const label = group.branch ? branchToLanguage(group.branch, language) : null
  const title = label ? `${track.against} ${label}` : track.mainLine
  return (
    <section aria-label={title} className={cn(branched && 'mt-9 first-of-type:mt-0')}>
      {branched && (
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="min-w-0 leading-9">
            <span className="font-display font-semibold text-sub sm:text-sub text-ink-900">
              {label ? (
                <>
                  {track.against}{' '}
                  <span className="moves">
                    <MoveText text={label} language={language} />
                  </span>
                </>
              ) : (
                title
              )}
            </span>
            {group.name && (
              <span lang={language} className="nb-ink text-body sm:text-sub">
                {' · '}
                {group.name}
              </span>
            )}
          </h3>
          <span className={cn('shrink-0 text-caption font-semibold', group.done === group.total ? 'text-accent' : 'text-ink-500')}>
            {format(track.branchDoneOf, { done: formatNumber(locale, group.done), total: formatNumber(locale, group.total) })}
          </span>
        </div>
      )}
      {group.line && (
        <p className="moves italic text-caption text-ink-500 leading-9">
          <MoveText text={group.line} language={language} />
        </p>
      )}
      <ol aria-label={format(track.branchLessons, { title })}>
        {group.rows.map((row) => (
          <IndexLine key={row.id} row={row} language={language} locale={locale} t={t} track={track} />
        ))}
      </ol>
    </section>
  )
}

function IndexLine({ row, language, locale, t, track }: { row: IndexRow; language: Language; locale: Locale; t: T; track: TrackT }) {
  const closed = row.state === 'locked' || row.state === 'paywalled'
  const current = row.state === 'current'

  // One ruled line per lesson (36px): the title, and its moves after it in a smaller hand (from
  // sm: on a phone the name alone keeps one line per lesson); a long one wraps onto the next
  // line of the ruling.
  const body = (
    <>
      <span aria-hidden className="nb-ink text-caption leading-9 text-ink-500 text-right tabular-nums">
        {formatNumber(locale, row.number)}
      </span>
      <span lang={language} className="min-w-0 leading-9">
        <span className="sr-only">{format(track.lessonNumber, { number: row.number })}</span>
        <span
          className={cn(
            'font-display text-body sm:text-body leading-none',
            row.titleIsMoves && 'moves',
            closed ? 'text-ink-500' : 'text-ink-900',
            current && 'nb-highlight font-semibold',
            !closed && 'group-hover:text-accent transition-colors',
          )}
        >
          <MoveText text={row.title} language={language} />
        </span>
        {row.trap && <span className={cn('ml-2 text-caption leading-none font-semibold', closed ? 'text-ink-500' : 'text-warning-strong')}>{track.trap}</span>}
        {row.moves && (
          <span className={cn('ml-2.5 text-caption leading-none break-words', !row.titleIsMoves && 'moves italic hidden sm:inline', closed ? 'text-ink-500' : 'text-ink-600')}>
            <MoveText text={row.moves} language={language} />
          </span>
        )}
      </span>
      <span className="shrink-0 leading-9 text-right">
        {row.state === 'done' ? (
          <>
            <span aria-hidden className="nb-ink text-sub leading-none text-pen">
              ✓
            </span>
            <span className="sr-only">{t.doneLabel}</span>
          </>
        ) : current ? (
          <span className="nb-ink text-caption leading-none text-margin-ink">{t.here}</span>
        ) : row.state === 'open' ? null : (
          <span className="sr-only">{row.state === 'paywalled' ? track.paywalled : track.locked}</span>
        )}
      </span>
    </>
  )

  const grid = 'grid grid-cols-[22px_minmax(0,1fr)_auto] sm:grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 sm:gap-x-4 items-start'
  return (
    <li>
      {closed ? (
        <div aria-disabled className={grid}>
          {body}
        </div>
      ) : (
        <Link
          href={`/lessons/${row.id}`}
          aria-current={current ? 'step' : undefined}
          className={cn(grid, 'group rounded-[4px] -mx-1 px-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)')}
        >
          {body}
        </Link>
      )}
    </li>
  )
}

function Notes({ opening, groups, orientation, locale, t }: { opening: OpeningDetail; groups: IndexGroup[]; orientation: 'white' | 'black'; locale: Locale; t: T }) {
  const { shown, more } = notebookNotes(opening.notes ?? [], groups)
  const anyDone = groups.some((g) => g.done > 0)
  return (
    <aside aria-labelledby="anotacoes" className="min-w-0 border-t border-dashed border-ink-300 pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
      <h2 id="anotacoes" className="font-display font-medium text-title sm:text-title leading-[72px] text-ink-900">
        {t.notes.title}
      </h2>
      {shown.length === 0 ? (
        <p className="nb-ink text-body leading-9">{anyDone ? t.notes.noPlans : t.notes.empty}</p>
      ) : (
        <>
          <ul className="space-y-9">
            {shown.map((entry) => (
              <NoteItem key={entry.note.lessonId} entry={entry} language={opening.language} orientation={orientation} locale={locale} t={t} />
            ))}
          </ul>
          {more.length > 0 && (
            <details className="mt-6 group/more">
              <summary className="cursor-pointer text-caption font-semibold text-accent hover:underline underline-offset-4 leading-9">
                {plural(locale, more.length, t.notes.more)}
              </summary>
              <ul className="mt-9 space-y-9">
                {more.map((entry) => (
                  <NoteItem key={entry.note.lessonId} entry={entry} language={opening.language} orientation={orientation} locale={locale} t={t} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </aside>
  )
}

function NoteItem({ entry, language, orientation, locale, t }: { entry: NotebookNote; language: Language; orientation: 'white' | 'black'; locale: Locale; t: T }) {
  const { note, row, board } = entry
  const number = formatNumber(locale, row.number)
  return (
    <li>
      {board && (
        <Taped tilt={row.number % 2 === 0 ? 2 : -2} className="mt-3 mb-5 ml-3 w-[150px]">
          <MiniBoard fen={note.fen} orientation={orientation} label={format(t.notes.board, { number })} className="w-full rounded-none border-2 shadow-sm" />
        </Taped>
      )}
      <MarginLabel as="h3" className="leading-9">
        {format(t.notes.lesson, { number })}
        {' · '}
        <span lang={language} className="normal-case tracking-normal">
          <MoveText text={row.title} language={language} />
        </span>
      </MarginLabel>
      <p lang={language} className="nb-ink text-body leading-9">
        <MoveText text={note.plan} language={language} />
      </p>
    </li>
  )
}
