import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { type Language, type OpeningDetail } from '@chess-openings/domain'
import type { DueReview } from '@/lib/api-client'
import { BookAbout } from '@/components/book/BookAbout'
import { BookContents } from '@/components/book/BookContents'
import { BookOpening } from '@/components/book/BookOpening'
import { BookPawns } from '@/components/book/BookPawns'
import { BookRest, BookSale } from '@/components/book/BookSale'
import { CourseViewBeacon } from '@/components/metrics/CourseViewBeacon'
import { PawnCount } from '@/components/book/PawnCount'
import { PlayLesson } from '@/components/book/PlayLesson'
import { MarginLabel, PencilProgress, Taped } from '@/components/notebook'
import { MiniBoard } from '@/components/chess/MiniBoard'
import { MoveText } from '@/components/chess/MoveText'
import { CourseAuthor } from '@/components/course/CourseAuthor'
import { CourseColophon } from '@/components/legal/CourseColophon'
import { UnlockCourse } from '@/components/UnlockCourse'
import { EmptyState, buttonClasses } from '@/components/ui'
import { bookOffer } from '@/lib/book-offer'
import { bookCover, isOpeningBook, shelfCover } from '@/lib/bookshelf'
import { courseFacts } from '@/lib/course-facts'
import { courseSale } from '@/lib/course-sale'
import { courseAction, courseIndex, notebookNotes, teachesWholeOpening, type CourseAction, type NotebookNote } from '@/lib/course-index'
import { paywalledLessonIds, unlockSample } from '@/lib/course-access'
import { courseName } from '@/lib/course-name'
import { whenBack } from '@/lib/pawn'
import { percent } from '@/lib/profile'
import { openingGameHref } from '@/lib/sparring'
import type { BotLevelKey } from '@/lib/sparring-bot'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { PathBar } from './PathChoice'

type T = Messages['openings']['course']

// The course page of who has an account: the public page's book (components/book), with the
// student's pawns, the one next step, and the plans of the lessons already done.
export function CourseNotebook({
  opening,
  due,
  opponent,
  interfaceLocale,
  locale,
  messages,
  nav,
}: {
  opening: OpeningDetail
  // The student's due reviews (every course); empty for a visitor.
  due: DueReview[]
  // Who the student would play this opening against; null when there is no game to offer yet.
  opponent: BotLevelKey | null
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
  const back = new Map(opening.notebook?.pawns.map((pawn) => [pawn.lessonId, pawn.nextReview]))
  const draft = opening.access.status === 'DRAFT'
  const groups = courseIndex({
    branches: opening.track.branches,
    nextLessonId: opening.track.nextLessonId,
    paywalled,
    openingName: opening.name,
    tutorial: opening.isTutorial,
    replies: opening.replies,
    allOpen: draft,
    back: (lessonId) => {
      const day = back.get(lessonId)
      return day ? format(t.back, { when: whenBack(messages.pawn, locale, day) }) : null
    },
  })
  const rows = groups.flatMap((g) => g.rows)
  const total = rows.length
  const done = rows.filter((r) => r.state === 'done').length
  const started = done > 0 || (opening.notebook?.pawns.some((pawn) => pawn.rank > 2) ?? false)
  const action = courseAction(groups, due)
  const startFen = opening.cover?.initialFen ?? null
  const cover = bookCover(opening, shelfCover(opening.cover, opening.language))
  const book = bookOffer({ ...opening, lessonCount: total, cover, startFen }, locale, messages)
  const aboutLines = isOpeningBook({ isTutorial: opening.isTutorial, startFen, side: cover?.player ?? null })
  const author = opening.offer?.author ?? null
  const free = total - paywalled.size
  // Nothing left to play without buying. The draft opens whole for its author, who still has to see
  // how it will be sold.
  const shut = action.kind === 'unlock'
  const over = action.kind === 'finished'
  const sale = paywalled.size > 0 || draft ? courseSale(opening, 'curso', locale) : null
  const openable = new Set(rows.filter((r) => r.state !== 'locked' && r.state !== 'paywalled').map((r) => r.id))
  const notes = notebookNotes(opening.notes ?? [], groups)
  const welcome = action.kind === 'start' ? rows.find((r) => r.optional && r.state === 'open') : undefined
  const next = 'next' in action ? action.next : 'row' in action ? action.row : null

  const playLink = aboutLines && opponent && (
    // A plain link: the address picks the position at each click, so nothing may prefetch it.
    <a href={openingGameHref(opening.slug)} className="mt-3 inline-block py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
      {format(messages.chess.sparring.playOpeningAgainst, { opponent: messages.chess.sparring.opponents[opponent] })}
    </a>
  )

  return (
    <main className="flex-1 px-4 py-3 sm:px-6 sm:py-6 lg:px-8 2xl:px-10">
      {/* Who has the course comes back to its page to study, not to see what it is. */}
      {!opening.access.granted && <CourseViewBeacon course={opening.slug} />}
      <div className="mx-auto max-w-[1040px]">
        <Link
          href="/openings"
          lang={interfaceLocale}
          className="-ml-1 inline-flex h-9 items-center gap-1 rounded-full px-2 text-caption font-medium text-ink-600 transition-colors hover:bg-surface-sunken hover:text-ink-900"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {nav.openings.track.backToCatalog}
        </Link>

        <div className="mt-2 space-y-7 sm:mt-3 sm:space-y-8">
          <BookOpening
            book={book}
            promise={opening.description ?? (over ? t.finished : messages.book[teachesWholeOpening(groups) ? 'wholePromise' : 'promise'])}
            moves={aboutLines ? (cover?.moves ?? null) : null}
            facts={started ? [] : courseFacts({ audience: opening.audience, minutesPerLesson: opening.minutesPerLesson, author: author?.name ?? null }, messages.book.facts)}
            author={author}
            by={messages.book.by}
            sale={sale && <BookSale course={opening.slug} sale={sale} author={author?.name ?? null} lessons={total} lead={shut} locale={locale} title={messages.book.whole} t={messages} />}
          >
            {total > 0 && (
              <>
                {!opening.notebook && started && (
                  <div className="mb-5 flex max-w-[420px] items-center gap-3">
                    <PencilProgress value={percent(done, total)} label={t.progressLabel} className="flex-1" />
                    <span className="whitespace-nowrap text-body text-ink-700">
                      {format(t.progress, { done: formatNumber(locale, done), total: formatNumber(locale, total) })}
                    </span>
                  </div>
                )}
                {shut && sale ? (
                  <p className="max-w-[36rem] text-body text-ink-700">{unlockSample(messages.access.unlock, free, total)}</p>
                ) : over && !opening.description ? null : (
                  <>
                    <MainAction action={action} sample={paywalled.size > 0} language={opening.language} locale={locale} messages={messages} />
                    {welcome && (
                      <p className="mt-2">
                        <Link href={`/lessons/${welcome.id}`} className="inline-flex min-h-11 items-center text-body text-accent underline underline-offset-4 hover:text-accent-hover">
                          {format(messages.book.welcome, { number: formatNumber(locale, welcome.number) })}
                        </Link>
                      </p>
                    )}
                  </>
                )}
              </>
            )}
          </BookOpening>

          {opening.paths.length > 1 && <PathBar opening={opening} t={messages.openings} />}

          {started && opening.notebook && total > 0 && (
            <BookPawns
              notebook={opening.notebook}
              current={next?.number}
              href={(pawn) => (openable.has(pawn.lessonId) ? `/lessons/${pawn.lessonId}` : '#indice')}
              t={messages}
              locale={locale}
            >
              <PawnCount count={opening.notebook.count} t={messages.pawn.count} locale={locale} className="text-title leading-tight max-md:text-sub" />
              {playLink}
            </BookPawns>
          )}

          {/* Who is choosing reads what the course gives; who is studying, only where they are. */}
          {started ? (
            <CourseAuthor author={author} language={opening.language} t={messages.access.author} />
          ) : (
            <div className="empty:hidden">
              <BookAbout outcomes={opening.outcomes} author={author} language={opening.language} t={messages} />
              {playLink}
            </div>
          )}

          {total === 0 ? (
            <EmptyState title={track.emptyTitle} description={track.emptyDescription} />
          ) : (
            <BookContents
              groups={groups}
              language={opening.language}
              locale={locale}
              student
              t={messages}
              foot={sale && paywalled.size > 0 && <BookRest course={opening.slug} sale={sale} free={free} total={total} t={messages.access} />}
              // Nothing until the first plan: an empty column says nothing to who has just arrived.
              aside={notes.shown.length > 0 && <Notes notes={notes} language={opening.language} orientation={cover?.player ?? 'white'} locale={locale} t={t} />}
            />
          )}

          {/* Sold only by code: no slip above, so the code goes here. */}
          {paywalled.size > 0 && !sale && (
            <div id="desbloquear" className="scroll-mt-6">
              <UnlockCourse description={unlockSample(messages.access.unlock, free, total)} t={messages.access} />
            </div>
          )}

          <CourseColophon course={courseName(opening.name)} author={author?.name ?? null} draft={draft} opening={aboutLines} t={messages.legal} />
        </div>
      </div>
    </main>
  )
}

function MainAction({ action, sample, language, locale, messages }: { action: CourseAction; sample: boolean; language: Language; locale: Locale; messages: Messages }) {
  const t = messages.openings.course
  const { book } = messages
  if (action.kind === 'finished') return <p className="max-w-[520px] font-display text-sub italic leading-snug text-pen">{t.finished}</p>

  const line = 'flex flex-col gap-x-5 gap-y-2 sm:flex-row sm:items-center'
  if (action.kind === 'review') {
    return (
      <div className={line}>
        <Link href={action.href} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
          {plural(locale, action.count, t.review)}
        </Link>
        {action.next && (
          <Link href={`/lessons/${action.next.id}`} className="self-center py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover sm:self-auto">
            {format(t.orContinue, { number: formatNumber(locale, action.next.number) })}
          </Link>
        )}
      </div>
    )
  }

  if (action.kind === 'unlock') {
    return (
      <Link href="#desbloquear" className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto' })}>
        {t.unlock}
      </Link>
    )
  }

  const { row } = action
  const words = action.kind === 'continue' ? book.goOn : sample ? book.playFree : book.playFirst
  return (
    <Link href={`/lessons/${row.id}`} className={buttonClasses({ size: 'name', className: 'w-full sm:w-auto' })}>
      <PlayLesson name={row.label} language={language}>
        {format(words, { number: formatNumber(locale, row.number) })}
      </PlayLesson>
    </Link>
  )
}

type NotesOf = ReturnType<typeof notebookNotes>

function Notes({ notes: { shown, more }, language, orientation, locale, t }: { notes: NotesOf; language: Language; orientation: 'white' | 'black'; locale: Locale; t: T }) {
  const list = (entries: NotebookNote[]) =>
    entries.map((entry) => <NoteItem key={entry.note.lessonId} entry={entry} language={language} orientation={orientation} locale={locale} t={t} />)
  return (
    <aside aria-labelledby="anotacoes" className="min-w-0 border-t border-dashed border-ink-300 pt-[35px] lg:border-l lg:border-t-0 lg:pl-9 lg:pt-0">
      <h2 id="anotacoes" className="font-display text-title pb-11 font-medium leading-7 text-ink-900">
        {t.notes.title}
      </h2>
      <ul className="space-y-9">{list(shown)}</ul>
      {more.length > 0 && (
        <details className="mt-9">
          <summary className="cursor-pointer text-body leading-9 text-accent underline-offset-4 hover:underline">{plural(locale, more.length, t.notes.more)}</summary>
          <ul className="mt-9 space-y-9">{list(more)}</ul>
        </details>
      )}
    </aside>
  )
}

function NoteItem({ entry, language, orientation, locale, t }: { entry: NotebookNote; language: Language; orientation: 'white' | 'black'; locale: Locale; t: T }) {
  const { note, row, board } = entry
  const number = formatNumber(locale, row.number)
  return (
    // flow-root and the board's size keep the note on the rules: margins and board add up to five lines.
    <li className="flow-root">
      {board && (
        <Taped tilt={row.number % 2 === 0 ? 2 : -2} className="mt-3 mb-5 ml-3 w-[148px]">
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
