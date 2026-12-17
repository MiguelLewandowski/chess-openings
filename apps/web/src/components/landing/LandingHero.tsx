import { GuestEntryButton } from '@/components/GuestButton'
import { loginPathFor } from '@/lib/safe-next-path'
import type { Messages } from '@/i18n/messages'
import { HeroLesson } from './HeroLesson'

type HomeText = Messages['home']

// The landing's first screen (the owner's choice of 17/12/2026, "variante A"): a short title and
// the main button above the real lesson, which the visitor plays right there. The shelf follows
// just under it. On a computer the whole of it fits the first screen: the board takes the height
// left under the header (64px), the title row (~6rem with the beginner's line) and the margins,
// never so wide that the page beside it drops under its 22rem, and never past 640px.
const BOARD = 'max(300px, min(calc(100dvh - 13.5rem), calc(100cqw - 23.25rem), 640px))'

const BEGINNER_BUTTON =
  'min-h-11 px-1! text-body! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!'

export function LandingHero({
  home,
  firstLesson,
  firstSteps,
}: {
  home: HomeText
  // The first lesson of the entry course (the main button) and of the beginner trail.
  firstLesson: string | undefined
  firstSteps: string | undefined
}) {
  const [before, after] = home.hero.title.split('{play}')
  return (
    <section aria-labelledby="titulo" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <h1
          id="titulo"
          className="font-display font-medium text-[28px] sm:text-[36px] leading-[1.08] tracking-[-0.01em] text-ink-900 text-balance max-w-[30ch]"
        >
          {before}
          <em className="text-(--title-em)">{home.hero.play}</em>
          {after}
        </h1>
        <div className="flex shrink-0 flex-col items-stretch sm:items-start lg:items-end">
          <GuestEntryButton label={home.hero.open} variant="primary" size="lg" next={firstLesson} guided buttonClassName="w-full sm:w-auto" />
          {/* For someone who never played: the first lesson of the beginner trail, guided, with
              no sign-up. On a phone the link is short, so the line stays one line and the lesson's
              comment still fits on the first screen under the board. */}
          {firstSteps && (
            <div className="flex flex-wrap items-center justify-center sm:justify-start lg:justify-end gap-x-1.5 text-body text-ink-700">
              <span>{home.hero.beginner}</span>
              <GuestEntryButton label={home.heroLesson.beginnerLink} variant="ghost" size="sm" next={firstSteps} trail className="sm:hidden" buttonClassName={BEGINNER_BUTTON} />
              <GuestEntryButton label={home.hero.beginnerLink} variant="ghost" size="sm" next={firstSteps} trail className="max-sm:hidden" buttonClassName={BEGINNER_BUTTON} />
            </div>
          )}
        </div>
      </div>
      {/* The closing's main button continues the course; a visitor goes through the login page,
          which lets them in as a guest and back to the lesson. */}
      <HeroLesson
        className="mt-3 sm:mt-4"
        board={BOARD}
        nextUrl={firstLesson ? loginPathFor(firstLesson) : '/register'}
        nextLabel={home.heroLesson.next}
      />
    </section>
  )
}
