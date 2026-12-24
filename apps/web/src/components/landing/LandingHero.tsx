import { GuestEntryButton } from '@/components/GuestButton'
import { GuestSaveInvite } from '@/components/GuestSaveInvite'
import { loginPathFor } from '@/lib/safe-next-path'
import { cn } from '@/lib/cn'
import type { Messages } from '@/i18n/messages'
import { GuestDoor } from './GuestDoor'
import { HeroLesson } from './HeroLesson'

type HomeText = Messages['home']

// The landing's first screen (the owner's choice of 17/12/2026, "variante A"): a short title above
// the real lesson, which the visitor plays right there. The shelf follows just under it. On a computer the whole of it fits the first screen: the board takes the height
// left under the header (64px), the title row (~6rem with the beginner's line) and the margins,
// never so wide that the page beside it drops under its 22rem, and never past 640px.
const BOARD = 'max(300px, min(calc(100dvh - 13.5rem), calc(100cqw - 23.25rem), 640px))'

// Where the closing's main button leads: the next lesson of the course the landing's lesson comes
// from, when it exists in the visitor's language; otherwise the main button's own lesson, under
// its own words. `door` is the lesson the button enters as a guest (see GuestDoor); `url` is the
// same way through the login page, for a click the browser handles by itself (a new tab).
export function landingClosing(home: HomeText, demoNext: string | undefined, firstLesson: string | undefined): { url: string; label: string; door: { next: string; guided: boolean } | null } {
  if (demoNext) return { url: loginPathFor(demoNext), label: home.heroLesson.next, door: { next: demoNext, guided: false } }
  if (firstLesson) return { url: loginPathFor(firstLesson), label: home.hero.open, door: { next: firstLesson, guided: true } }
  return { url: '/register', label: home.hero.open, door: null }
}

const TEXT_LINK =
  'min-h-11 px-1! text-body! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!'

// For someone who never played: the first lesson of the beginner trail, guided, with no sign-up.
function BeginnerLine({ home, firstSteps, className }: { home: HomeText; firstSteps: string; className: string }) {
  return (
    <div className={cn('flex-wrap items-center gap-x-1.5 text-body text-ink-700', className)}>
      <span>{home.hero.beginner}</span>
      <GuestEntryButton label={home.heroLesson.beginnerLink} variant="ghost" size="sm" next={firstSteps} trail buttonClassName={TEXT_LINK} />
    </div>
  )
}

export function LandingHero({
  home,
  guest,
  firstLesson,
  firstSteps,
  demoNext,
}: {
  home: HomeText
  // The guest's words (common.guest): the closing's invitation to keep the progress.
  guest: Messages['common']['guest']
  // The first lesson of the entry course (the main button) and of the beginner trail.
  firstLesson: string | undefined
  firstSteps: string | undefined
  // The lesson after the landing's one, in its course (see demoCourseNextLesson).
  demoNext: string | undefined
}) {
  const [before, after] = home.hero.title.split('{play}')
  const closing = landingClosing(home, demoNext, firstLesson)
  return (
    <section aria-labelledby="titulo" className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-3 sm:pt-5">
      <div className="flex flex-col gap-1 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
        <h1
          id="titulo"
          className="font-display font-medium text-[26px] sm:text-[36px] leading-[1.08] tracking-[-0.01em] text-ink-900 text-balance max-w-[30ch]"
        >
          {before}
          <em className="text-(--title-em)">{home.hero.play}</em>
          {after}
        </h1>
        <div className="flex shrink-0 flex-col items-start lg:items-end">
          {/* A link, not a button: the one green button of the first screen is the lesson's own. */}
          <div className="-my-2 flex flex-wrap items-center gap-x-1.5 text-body text-ink-700 lg:my-0">
            <span>{home.hero.free}</span>
            <GuestEntryButton label={home.hero.enter} variant="ghost" size="sm" next={firstLesson} guided buttonClassName={TEXT_LINK} />
          </div>
          {firstSteps && <BeginnerLine home={home} firstSteps={firstSteps} className="hidden lg:flex" />}
        </div>
      </div>
      <GuestDoor href={closing.url} door={closing.door}>
        <HeroLesson
          className="mt-2 sm:mt-4"
          board={BOARD}
          nextUrl={closing.url}
          nextLabel={closing.label}
          closingNote={
            <GuestSaveInvite t={{ ...guest, saveBody: home.heroLesson.saveBody }} next={demoNext ?? firstLesson ?? '/openings'} />
          }
        />
      </GuestDoor>
      {/* Below the lesson until the title has room beside it, so the board and its button come first. */}
      {firstSteps && <BeginnerLine home={home} firstSteps={firstSteps} className="mt-3 flex justify-center lg:hidden" />}
    </section>
  )
}
