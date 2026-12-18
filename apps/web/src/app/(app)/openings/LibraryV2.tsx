import Link from 'next/link'
import type { ContinueLesson, OpeningSummary, TrailProgress } from '@chess-openings/domain'
import { COURSE_LANGUAGE_BADGE, type CourseCover } from '@/lib/course-cover'
import { clothFor } from '@/lib/bookshelf'
import { readingState } from '@/lib/library'
import { bySubject, inStudyOrder, nextBook, subjectOf, type Subject, type SubjectBook } from '@/lib/library-v2'
import { courseName } from '@/lib/course-name'
import { cn } from '@/lib/cn'
import { format, formatNumber, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { buttonClasses } from '@/components/ui'
import { ShelfBook } from '@/components/shelf/ShelfBook'
import { ShelfV2 } from '@/components/shelf/ShelfV2'

// Prototype: five layouts of the library for the owner to compare (/openings?v=1..5). The books,
// their riffle and sounds are the real ones; only what surrounds them changes. Portuguese only
// until one is chosen (then its strings move to i18n/messages).

export type V2Book = SubjectBook & { opening: OpeningSummary; cover: CourseCover | null }

export interface V2Props {
  variant: number
  books: V2Book[]
  continueLesson: ContinueLesson | null
  trail: TrailProgress | null
  locale: Locale
  messages: Messages
  filter: string | null
}

const SUBJECT_TITLE: Record<Subject, string> = {
  start: 'Comece aqui',
  white: 'Aberturas de brancas',
  black: 'Aberturas de pretas',
  endgames: 'Finais',
  other: 'Mais livros',
}

export function LibraryV2(props: V2Props) {
  const continueSlug = props.continueLesson?.hasProgress ? props.continueLesson.openingSlug : null
  const next = nextBook(props.books, continueSlug)
  const shared = { ...props, next }
  switch (props.variant) {
    case 1:
      return <BySubject {...shared} />
    case 2:
      return <DeskAndShelf {...shared} />
    case 3:
      return <MineAndCatalog {...shared} />
    case 4:
      return <Paths {...shared} />
    default:
      return <WholeCase {...shared} />
  }
}

type Shared = V2Props & { next: V2Book | null }

// ─── 1. Shelves by subject ───────────────────────────────────────────────────
function BySubject({ books, next, continueLesson, trail, locale, messages }: Shared) {
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <ContinueLine next={next} continueLesson={continueLesson} />
      {bySubject(books).map(({ subject, books: shelf }) => (
        <ShelfV2
          key={subject}
          label={SUBJECT_TITLE[subject]}
          heading={<ShelfTitle>{SUBJECT_TITLE[subject]}</ShelfTitle>}
          aside={subject === 'start' ? <TrailLink trail={trail} /> : null}
        >
          {shelf.map((book) => (
            <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} />
          ))}
        </ShelfV2>
      ))}
    </div>
  )
}

const SHORT_TITLE: Record<Subject, string> = { start: 'Para começar', white: 'Brancas', black: 'Pretas', endgames: 'Finais', other: 'Outros' }

// ─── 2. Desk and shelf ───────────────────────────────────────────────────────
function DeskAndShelf({ books, next, continueLesson, trail, locale, messages }: Shared) {
  const rest = books.filter((b) => b !== next)
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      {next && (
        <section aria-label="Na mesa" className="v2-desk -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 pt-6">
          <div className="grid items-end gap-x-10 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            <ul className="v2-desk-book order-2 sm:order-1" aria-label={courseName(next.opening.name)}>
              <V2BookItem book={next} locale={locale} messages={messages} open foot={false} />
            </ul>
            <div className="order-1 sm:order-2 pb-6 max-w-[520px]">
              <NextText next={next} continueLesson={continueLesson} large />
            </div>
          </div>
          <div aria-hidden className="v2-desk-top -mx-4 sm:-mx-6 lg:-mx-8" />
        </section>
      )}
      <section aria-label="Na estante" className="flex flex-col gap-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-x-3 gap-y-1">
          <ShelfTitle>Na estante</ShelfTitle>
          <TrailLink trail={trail} />
        </div>
        <div className="flex flex-wrap gap-x-6 sm:gap-x-10 gap-y-4">
          {bySubject(rest).map(({ subject, books: shelf }) => (
            <div key={subject} className="min-w-0">
              <h3 className="font-display italic text-[20px] leading-tight text-ink-700">{SHORT_TITLE[subject]}</h3>
              <ShelfV2 label={SUBJECT_TITLE[subject]} layout="wrap" size="sm">
                {shelf.map((book) => (
                  <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} />
                ))}
              </ShelfV2>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

// ─── 3. My books and the catalog ─────────────────────────────────────────────
const FILTERS: { key: string; label: string; test: (b: V2Book) => boolean }[] = [
  { key: 'todos', label: 'Todos', test: () => true },
  { key: 'comecar', label: 'Para começar', test: (b) => subjectOf(b) === 'start' },
  { key: 'brancas', label: 'De brancas', test: (b) => subjectOf(b) === 'white' },
  { key: 'pretas', label: 'De pretas', test: (b) => subjectOf(b) === 'black' },
  { key: 'finais', label: 'Finais', test: (b) => subjectOf(b) === 'endgames' },
]

function MineAndCatalog({ books, filter, locale, messages, next, continueLesson }: Shared) {
  const mine = inStudyOrder(books.filter((b) => readingState(b) !== 'new')).sort(
    (a, b) => Number(readingState(a) === 'finished') - Number(readingState(b) === 'finished'),
  )
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0]
  const catalog = inStudyOrder(books.filter((b) => readingState(b) === 'new' && active.test(b)))
  const finished = mine.filter((b) => readingState(b) === 'finished').length
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      {mine.length > 0 ? (
        <ShelfV2
          label="Meus livros"
          heading={<ShelfTitle>Meus livros</ShelfTitle>}
          aside={
            <span className="hidden sm:inline text-caption text-ink-600">
              {mine.length - finished} em leitura · {finished} {finished === 1 ? 'lido' : 'lidos'}
            </span>
          }
        >
          {mine.map((book) => (
            <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} />
          ))}
        </ShelfV2>
      ) : (
        <ContinueLine next={next} continueLesson={continueLesson} />
      )}
      <section aria-label="Todos os livros" className="flex flex-col gap-3">
        <ShelfTitle>Todos os livros</ShelfTitle>
        <nav aria-label="Filtrar livros" className="-mx-4 px-4 flex gap-2 overflow-x-auto [scrollbar-width:none]">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/openings?v=3&f=${f.key}`}
              scroll={false}
              aria-current={f === active ? 'page' : undefined}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-caption font-medium no-underline',
                f === active ? 'border-ink-900 bg-ink-900 text-surface-card' : 'border-border-default text-ink-700 hover:border-accent',
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        {catalog.length > 0 ? (
          <ShelfV2 label={`Todos os livros: ${active.label}`}>
            {catalog.map((book) => (
              <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} />
            ))}
          </ShelfV2>
        ) : (
          <p className="py-8 text-body text-ink-600">Você já começou todos os livros deste assunto.</p>
        )}
      </section>
    </div>
  )
}

// ─── 4. Paths: the shelves in the order of study ─────────────────────────────
const STAGES: { key: string; title: string; detail: string; subjects: Subject[]; slugs?: (b: V2Book) => boolean }[] = [
  { key: 'regras', title: 'Aprender a jogar', detail: 'Como as peças se movem e as primeiras ideias. Faz parte da trilha Do zero aos 1000.', subjects: ['start'] },
  { key: 'abertura', title: 'Escolher uma abertura', detail: 'Uma com as brancas e uma com as pretas bastam para começar.', subjects: ['white', 'black', 'other'] },
  { key: 'finais', title: 'Terminar bem as partidas', detail: 'Do mate com duas torres ao bispo e cavalo, na ordem.', subjects: ['endgames'] },
]

function Paths({ books, next, continueLesson, trail, locale, messages }: Shared) {
  const stages = STAGES.map((stage) => ({ ...stage, books: inStudyOrder(books.filter((b) => stage.subjects.includes(subjectOf(b)))) })).filter(
    (s) => s.books.length > 0,
  )
  const here = stages.find((s) => next && s.books.includes(next))
  return (
    <div className="flex flex-col gap-8 sm:gap-10">
      <ContinueLine next={next} continueLesson={continueLesson} />
      <ol className="flex flex-col gap-8 sm:gap-10">
        {stages.map((stage, i) => {
          const done = stage.books.filter((b) => readingState(b) === 'finished').length
          return (
            <li key={stage.key} className="grid gap-x-6 sm:grid-cols-[48px_minmax(0,1fr)]">
              <span aria-hidden className="hidden sm:block font-display text-[40px] leading-none text-ink-400 pt-1">
                {i + 1}
              </span>
              <ShelfV2
                label={stage.title}
                heading={
                  <div>
                    <h2 className="font-display font-semibold text-[24px] sm:text-[28px] leading-tight text-ink-900">
                      <span className="sm:hidden">{i + 1}. </span>
                      {stage.title}
                      {stage === here && <span className="ml-3 align-middle text-caption font-semibold text-accent">Você está aqui</span>}
                    </h2>
                    <p className="text-caption text-ink-600">
                      {stage.detail} {done > 0 && `${done} de ${stage.books.length} lidos.`}
                    </p>
                  </div>
                }
                aside={stage.key === 'regras' ? <TrailLink trail={trail} /> : null}
              >
                {stage.books.map((book) => (
                  <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} />
                ))}
              </ShelfV2>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// ─── 5. The whole case in view ───────────────────────────────────────────────
function WholeCase({ books, next, continueLesson, locale, messages }: Shared) {
  return (
    <div className="flex flex-col gap-6">
      <ContinueLine next={next} continueLesson={continueLesson} />
      <section aria-label="A estante" className="shelf-cabinet -mx-4 sm:mx-0 rounded-none sm:rounded-[6px] px-3 sm:px-6 py-5 sm:py-6">
        <div className="flex flex-wrap gap-x-8 gap-y-6">
          {bySubject(books).map(({ subject, books: shelf }) => (
            <div key={subject} className="min-w-0">
              <span className="v2-plate">{SUBJECT_TITLE[subject]}</span>
              <ShelfV2 label={SUBJECT_TITLE[subject]} layout="wrap" size="sm">
                {shelf.map((book) => (
                  <V2BookItem key={book.opening.id} book={book} locale={locale} messages={messages} onDark />
                ))}
              </ShelfV2>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

// ─── Shared parts ────────────────────────────────────────────────────────────
function ShelfTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="font-display font-semibold text-[24px] sm:text-[28px] leading-tight text-ink-900">{children}</h2>
}

function TrailLink({ trail }: { trail: TrailProgress | null }) {
  const counted = trail && trail.started ? ` · ${trail.doneSteps} de ${trail.totalSteps} passos` : ''
  return (
    <Link href="/trilha" className="text-caption font-semibold text-accent no-underline hover:underline">
      Trilha Do zero aos 1000{counted} <span aria-hidden>&rarr;</span>
    </Link>
  )
}

function nextHref(next: V2Book, continueLesson: ContinueLesson | null): string {
  return continueLesson && continueLesson.openingSlug === next.slug ? `/lessons/${continueLesson.lessonId}` : `/openings/${next.slug}`
}

function NextText({ next, continueLesson, large = false }: { next: V2Book; continueLesson: ContinueLesson | null; large?: boolean }) {
  const [name] = courseName(next.opening.name).split(/:\s*/, 2)
  const reading = readingState(next) === 'reading'
  const lesson = continueLesson && continueLesson.openingSlug === next.slug ? continueLesson.lessonTitle : null
  return (
    <div className="min-w-0">
      <p className="text-caption text-ink-600">{reading ? 'Você está lendo' : 'Sugestão para começar'}</p>
      <h2 className={cn('font-display font-semibold leading-tight text-ink-900', large ? 'text-[28px] sm:text-[36px]' : 'text-[22px] sm:text-[24px]')}>{name}</h2>
      {reading && (
        <div className="mt-2 flex items-center gap-3">
          <span className="v2-bar w-40" aria-hidden>
            <span style={{ width: `${Math.round((100 * next.done) / next.total)}%` }} />
          </span>
          <span className="text-caption text-ink-700 tabular-nums">
            {next.done} de {next.total} lições
          </span>
        </div>
      )}
      {lesson && large && <p className="mt-2 text-body text-ink-700">Próxima: {lesson}</p>}
      <Link href={nextHref(next, continueLesson)} className={buttonClasses({ size: 'md', className: 'mt-4' })}>
        {reading ? 'Continuar' : 'Começar'}
      </Link>
    </div>
  )
}

// One line at the top: what to open next, with its button.
function ContinueLine({ next, continueLesson }: { next: V2Book | null; continueLesson: ContinueLesson | null }) {
  if (!next) return null
  const [name] = courseName(next.opening.name).split(/:\s*/, 2)
  const reading = readingState(next) === 'reading'
  const lesson = continueLesson && continueLesson.openingSlug === next.slug ? continueLesson.lessonTitle : null
  return (
    <section
      aria-label="Continuar"
      className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 rounded-[10px] border border-border-default bg-surface-card px-4 py-3 sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <p className="font-display font-medium text-[21px] leading-tight text-ink-900 truncate">
          {reading ? 'Continuar ' : 'Começar por '}
          <span className="italic">{name}</span>
        </p>
        <p className="text-caption text-ink-600 truncate">
          {reading ? `${next.done} de ${next.total} lições${lesson ? ` · Próxima: ${lesson}` : ''}` : `${next.total} lições`}
        </p>
      </div>
      <Link href={nextHref(next, continueLesson)} className={buttonClasses({ size: 'md', className: 'w-full sm:w-auto' })}>
        {reading ? 'Continuar' : 'Começar'}
      </Link>
    </section>
  )
}

function V2BookItem({
  book,
  locale,
  messages,
  open = false,
  foot = true,
  onDark = false,
}: {
  book: V2Book
  locale: Locale
  messages: Messages
  open?: boolean
  foot?: boolean
  onDark?: boolean
}) {
  const { opening, cover, done, total } = book
  const t = messages.openings
  const shelfText = messages.home.shelf
  const [name, subtitle] = courseName(opening.name).split(/:\s*/, 2)
  const state = readingState(book)
  const lessons = plural(locale, total, shelfText.lessons)
  const counted = format(t.catalog.lessonsDone, { done: formatNumber(locale, done), total: formatNumber(locale, total) })
  const side = opening.isTutorial
    ? shelfText.tutorial
    : book.endgame
      ? 'Finais'
      : cover
        ? cover.player === 'white'
          ? shelfText.white
          : shelfText.black
        : null
  const badge = opening.language !== locale ? COURSE_LANGUAGE_BADGE[opening.language] : null
  return (
    <ShelfBook
      href={`/openings/${opening.slug}`}
      name={name}
      subtitle={subtitle}
      language={opening.language}
      cloth={clothFor(opening.slug, opening.isTutorial)}
      cover={cover}
      side={side}
      badge={badge}
      boardLabel={cover?.moves ? format(shelfText.position, { name, moves: cover.moves }) : name}
      footer={state === 'new' ? lessons : format(t.library.progress, { done: formatNumber(locale, done), total: formatNumber(locale, total) })}
      pageNote={state === 'new' ? lessons : counted}
      pageAction={state === 'new' ? shelfText.start : state === 'reading' ? t.catalog.continue : t.library.review}
      ariaLabel={[name, side?.toLowerCase(), state === 'new' ? lessons : counted, badge].filter(Boolean).join(', ')}
      ribbon={state === 'reading'}
      open={open}
    >
      {foot && state !== 'new' && (
        <span aria-hidden className="v2-foot">
          <span className="v2-bar">
            <span style={{ width: `${Math.round((100 * done) / total)}%` }} />
          </span>
          <span className={cn('mt-1 block text-caption tabular-nums', onDark ? 'text-[#E8D9B8]' : 'text-ink-600')}>
            {state === 'finished' ? 'Lido' : `${done} de ${total}`}
          </span>
        </span>
      )}
    </ShelfBook>
  )
}
