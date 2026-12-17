import type { OpeningSummary } from '@chess-openings/domain'
import { GuestEntryButton } from '@/components/GuestButton'
import { ENTRY_COURSE } from '@/lib/first-visit'
import type { HeroVariant } from '@/lib/hero-variant'
import type { CourseCover } from '@/lib/course-cover'
import { bookCover } from '@/lib/bookshelf'
import { loginPathFor } from '@/lib/safe-next-path'
import type { Locale } from '@/i18n/locales'
import type { Messages } from '@/i18n/messages'
import { AppWindow } from './AppWindow'
import { Book } from './Bookshelf'
import { HeroLesson } from './HeroLesson'
import { HeroShelfRow } from './HeroShelfRow'

type HomeText = Messages['home']

// The board's side beside the page, from the two-column layout: as large as the height left under
// the header and the hero's title row allows (`reserved`), never so wide that the page beside it
// drops under its 22rem, and never past 640px.
const boardSize = (reserved: string) => `max(300px, min(calc(100dvh - ${reserved}), calc(100cqw - 23.25rem), 640px))`

// The course the landing's lesson comes from (the Bishop's Opening): its book is the one that
// opens here, beside the lesson.
const DEMO_COURSE = ENTRY_COURSE.pt

export interface LessonHeroProps {
  variant: HeroVariant
  home: HomeText
  locale: Locale
  books: OpeningSummary[]
  covers: Map<string, CourseCover | null>
  firstLesson: string | undefined
  firstSteps: string | undefined
}

// The landing's first screen opening on the real lesson, in three versions under study
// (?hero=a|b|c): A, the lesson under a short title; B, the lesson inside the app's frame; C, the
// lesson beside the title and a small shelf. Each has one main button and the beginner's way in.
export function LessonHero(props: LessonHeroProps) {
  if (props.variant === 'b') return <HeroB {...props} />
  if (props.variant === 'c') return <HeroC {...props} />
  return <HeroA {...props} />
}

function Title({ home, className }: { home: HomeText; className: string }) {
  const [before, after] = home.hero.title.split('{play}')
  return (
    <h1 id="titulo" className={className}>
      {before}
      <em className="text-(--title-em)">{home.hero.play}</em>
      {after}
    </h1>
  )
}

function MainButton({ home, firstLesson, className }: { home: HomeText; firstLesson: string | undefined; className?: string }) {
  return <GuestEntryButton label={home.hero.open} variant="primary" size="lg" next={firstLesson} guided className={className} buttonClassName="w-full sm:w-auto" />
}

function Beginner({ home, firstSteps, className }: { home: HomeText; firstSteps: string | undefined; className?: string }) {
  if (!firstSteps) return null
  return (
    <p className={className}>
      <span className="text-ink-700">{home.hero.beginner}</span>{' '}
      <GuestEntryButton
        label={home.hero.beginnerLink}
        variant="ghost"
        size="sm"
        next={firstSteps}
        trail
        className="inline-block"
        buttonClassName="min-h-11 px-1! text-body! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!"
      />
    </p>
  )
}

// The closing's main button continues the course; a visitor goes through the login page, which
// lets them in as a guest and back to the lesson.
const closingWay = (home: HomeText, firstLesson: string | undefined) => ({
  nextUrl: firstLesson ? loginPathFor(firstLesson) : '/register',
  nextLabel: home.heroLesson.next,
})

// The title on the left, the button and the beginner's way on the right; on a phone, one under
// the other.
function TitleRow({ home, firstLesson, firstSteps }: Pick<LessonHeroProps, 'home' | 'firstLesson' | 'firstSteps'>) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
      <Title home={home} className="font-display font-medium text-[30px] sm:text-[36px] leading-[1.08] tracking-[-0.01em] text-ink-900 text-balance max-w-[30ch]" />
      <div className="flex shrink-0 flex-col items-stretch sm:items-start lg:items-end">
        <MainButton home={home} firstLesson={firstLesson} />
        <Beginner home={home} firstSteps={firstSteps} className="text-body text-center sm:text-left lg:text-right" />
      </div>
    </div>
  )
}

function HeroA({ home, firstLesson, firstSteps }: LessonHeroProps) {
  const way = closingWay(home, firstLesson)
  return (
    <section aria-labelledby="titulo" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5">
      <TitleRow home={home} firstLesson={firstLesson} firstSteps={firstSteps} />
      {/* 64px of header, the title row (~6rem with the beginner's line) and the margins. */}
      <HeroLesson className="mt-4" board={boardSize('13.5rem')} {...way} />
    </section>
  )
}

function HeroB({ home, firstLesson, firstSteps }: LessonHeroProps) {
  const way = closingWay(home, firstLesson)
  return (
    <section aria-labelledby="titulo" className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5">
      <TitleRow home={home} firstLesson={firstLesson} firstSteps={firstSteps} />
      <div className="mt-4">
        <AppWindow label={home.heroLesson.window}>
          {/* As A, plus the window's border and its 1rem of padding around the lesson. */}
          <HeroLesson board={boardSize('16rem')} {...way} />
        </AppWindow>
      </div>
    </section>
  )
}

function HeroC({ home, locale, books, covers, firstLesson, firstSteps }: LessonHeroProps) {
  const way = closingWay(home, firstLesson)
  const here = books.find((c) => c.slug === DEMO_COURSE || c.paths.some((p) => p.slug === DEMO_COURSE))
  const row = [...(here ? [here] : []), ...books.filter((c) => c !== here)].slice(0, 4)
  return (
    <section
      aria-labelledby="titulo"
      className="mx-auto max-w-[1280px] px-4 lg:px-3 pt-4 sm:pt-5 grid grid-cols-1 gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-4 lg:items-start"
    >
      <div className="min-w-0">
        <Title home={home} className="font-display font-medium text-[30px] sm:text-[34px] leading-[1.08] tracking-[-0.01em] text-ink-900 text-balance" />
        <MainButton home={home} firstLesson={firstLesson} className="mt-5" />
        <Beginner home={home} firstSteps={firstSteps} className="mt-1 text-body text-center lg:text-left" />
        {row.length > 0 && (
          <div className="hero-shelf hidden lg:block relative mt-3">
            <div aria-hidden className="shelf-cabinet absolute inset-x-0 top-[64px] bottom-[18px] rounded-t-[3px]" />
            <HeroShelfRow label={home.shelf.label} here={here ? `/openings/${here.slug}` : undefined}>
              {row.map((course) => (
                <Book
                  key={course.id}
                  course={course}
                  cover={bookCover(course, covers.get(course.id))}
                  locale={locale}
                  t={home.shelf}
                  compact
                  pageAction={course === here ? home.heroLesson.here : undefined}
                />
              ))}
            </HeroShelfRow>
            <div aria-hidden className="plank relative z-[3] h-[18px] rounded-[2px]" />
          </div>
        )}
      </div>
      {/* 64px of header and the margins above and under the lesson. */}
      <HeroLesson board={boardSize('6.5rem')} {...way} />
    </section>
  )
}
