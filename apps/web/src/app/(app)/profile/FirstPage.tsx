import Link from 'next/link'
import { PAWN_HOME, PAWN_QUEEN, type Notebook } from '@chess-openings/domain'
import { PawnCount } from '@/components/book/PawnCount'
import { MoveText } from '@/components/chess/MoveText'
import { SheetAction, SheetTitle } from '@/components/notebook'
import { PawnBoard, buttonClasses } from '@/components/ui'
import { FRAME, PrintedBoard, type PrintedFile } from '@/components/ui/PrintedBoard'
import { courseName } from '@/lib/course-name'
import { whenBack } from '@/lib/pawn'
import { countNotebooks, nextQueen, type NextQueen } from '@/lib/profile-notebook'
import { TRAIL_FOLLOW_PATH } from '@/lib/trail'
import { SharePage } from './SharePage'
import { format, plural } from '@/i18n/format'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'

export interface FirstAction {
  href: string
  label: string
  // Offers the trail beside the button: this student was not asked yet if they know the moves.
  beginner: boolean
}

// What fits on the first screen, on a laptop and on a phone, and tells one thing: the lines known
// by heart and the next one to get there. On the first day, the same board with every pawn at
// home, and the button that moves the first.
export function FirstPage({ name, notebooks, action, now, locale, t: messages }: { name: string; notebooks: Notebook[]; action: FirstAction; now: Date; locale: Locale; t: Messages }) {
  const t = messages.profile
  const lead = notebooks[0]
  const { queens, onTheWay } = countNotebooks(notebooks)
  const sentence = !lead
    ? t.empty.lead
    : queens === 0
      ? plural(locale, onTheWay, t.toFirst)
      : [plural(locale, queens, t.known), onTheWay > 0 && plural(locale, onTheWay, t.more)].filter(Boolean).join(' ')
  const next = nextQueen(notebooks)

  return (
    <>
      <SheetTitle className="wrap-anywhere">{name ? format(t.title, { name }) : t.guestTitle}</SheetTitle>
      <p className="max-w-[780px] text-pretty text-[19px] sm:text-[20px] leading-9 text-ink-700">{sentence}</p>
      {lead ? (
        <section aria-label={t.notebooks.title} className="board-room mt-2 flex flex-col gap-x-9 gap-y-3 sm:mt-[18px] sm:gap-y-4 md:flex-row md:items-start">
          <LeadNotebook notebook={lead} locale={locale} t={messages} />
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:gap-4">
            {next && <NextQueenNote next={next} elsewhere={next.notebook !== lead} now={now} locale={locale} t={messages} />}
            <SharePage />
          </div>
        </section>
      ) : (
        <>
          <SheetAction>
            <Link href={action.href} className={buttonClasses({ size: 'lg', className: 'w-full sm:w-auto sm:min-w-[260px]' })}>{action.label}</Link>
            {action.beginner && <Link href={TRAIL_FOLLOW_PATH} prefetch={false} className="link-pen text-center text-body leading-9">{t.empty.beginner}</Link>}
          </SheetAction>
          <HomeBoard t={t.empty} />
        </>
      )}
    </>
  )
}

function LeadNotebook({ notebook, locale, t }: { notebook: Notebook; locale: Locale; t: Messages }) {
  const name = courseName(notebook.name)
  return (
    <div className="nb-clear min-w-0 md:flex-[0_1_auto]" style={{ width: `calc(${notebook.pawns.length * 33 + 2 * FRAME}px * var(--board-scale, 1))`, maxWidth: '100%' }}>
      <PawnBoard notebook={{ ...notebook, name }} t={t.pawn} locale={locale} square={33} numbers={false} />
      <div className="flex flex-wrap items-baseline gap-x-2 leading-9">
        <Link href={`/openings/${notebook.slug}`} lang={notebook.language} className="font-display text-[20px] font-semibold text-ink-900 hover:text-accent">{name}</Link>
        <PawnCount count={notebook.count} t={t.pawn.count} locale={locale} className="text-body text-ink-700" />
      </div>
    </div>
  )
}

// One file of the board, larger: the pawn where it stands, the way it came and the queen in
// pencil. The words say only what the drawing cannot: the line, and the day it comes back.
function NextQueenNote({ next: { notebook, pawn }, elsewhere, now, locale, t }: { next: NextQueen; elsewhere: boolean; now: Date; locale: Locale; t: Messages }) {
  const words = t.profile.nextQueen
  const file: PrintedFile = { key: pawn.lessonId, rank: pawn.rank, lit: pawn.litSquare }
  return (
    <div className="nb-clear flex min-w-0 max-w-full gap-5">
      <PrintedBoard files={[file]} side={notebook.side} square={26} path goal className="h-[148px] w-auto shrink-0 sm:h-[192px]" />
      <div className="min-w-0 max-w-[320px]">
        <h2 className="font-display text-[20px] font-semibold leading-9 text-ink-900">{words.title}</h2>
        <p className="line-clamp-2 text-body leading-9 text-ink-900 max-sm:line-clamp-1">
          <Link href={`/lessons/${pawn.lessonId}`} lang={notebook.language} className="link-pen">
            <MoveText text={pawn.title} language={notebook.language} />
          </Link>
        </p>
        {elsewhere && <p lang={notebook.language} className="truncate text-body leading-9 text-ink-700">{courseName(notebook.name)}</p>}
        <p className="text-body leading-9 text-ink-700">
          {plural(locale, PAWN_QUEEN - pawn.rank, words.squares)}{' '}
          {pawn.nextReview && format(t.pawn.lineBack, { when: pawn.due ? t.pawn.when.today : whenBack(t.pawn, locale, pawn.nextReview, now) })}
        </p>
      </div>
    </div>
  )
}

const HOME_FILES: PrintedFile[] = Array.from({ length: 8 }, (_, i) => ({ key: String(i), rank: PAWN_HOME, lit: null }))

// The board of whoever has not played a line: eight pawns at home, the queens still in pencil, and
// beside them, at their height, what each end of the board means.
function HomeBoard({ t }: { t: Messages['profile']['empty'] }) {
  return (
    <div className="flex items-stretch gap-4 max-sm:mt-4 sm:gap-6">
      <div role="img" aria-label={t.picture} className="nb-clear shrink-0">
        <PrintedBoard files={HOME_FILES} side="white" square={36} goal className="block h-auto w-[190px] sm:w-[298px]" />
      </div>
      <div aria-hidden className="nb-ink nb-clear flex min-w-0 flex-col justify-between py-1 text-[18px] leading-6 sm:text-[20px] sm:leading-9">
        <p>{t.top}</p>
        <p className="max-sm:hidden">{t.middle}</p>
        <p>{t.bottom}</p>
      </div>
    </div>
  )
}
