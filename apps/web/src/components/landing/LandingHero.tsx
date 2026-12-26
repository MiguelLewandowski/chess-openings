import { GuestEntryButton } from '@/components/GuestButton'
import { GuestSaveInvite } from '@/components/GuestSaveInvite'
import { loginPathFor } from '@/lib/safe-next-path'
import { cn } from '@/lib/cn'
import type { Messages } from '@/i18n/messages'
import { GuestDoor } from './GuestDoor'
import { HeroLesson } from './HeroLesson'

type HomeText = Messages['home']

// The landing's first screen (the owner's choice of 17/12/2026, "variante A"): a short title above
// the real lesson, which the visitor plays right there. The shelf follows just under it. The
// lesson's height leaves the first screen whole (see `data-embedded` in lesson.css).
// Where the closing's main button leads: the next lesson of the course the landing's lesson comes
// from, when it exists in the visitor's language; otherwise the main button's own lesson, under
// its own words. `door` is the lesson the button enters as a guest (see GuestDoor); `url` is the
// same way through the login page, for a click the browser handles by itself (a new tab).
export function landingClosing(home: HomeText, demoNext: string | undefined, firstLesson: string | undefined): { url: string; label: string; door: string | null } {
  if (demoNext) return { url: loginPathFor(demoNext), label: home.heroLesson.next, door: demoNext }
  if (firstLesson) return { url: loginPathFor(firstLesson), label: home.hero.open, door: firstLesson }
  return { url: '/register', label: home.hero.open, door: null }
}

const TEXT_LINK =
  'min-h-11 px-1! text-body! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!'

// For someone who never played: the first lesson of the beginner trail, with no sign-up.
function BeginnerLine({ home, firstSteps, className }: { home: HomeText; firstSteps: string; className: string }) {
  return (
    <div className={cn('flex-wrap items-center gap-x-1.5 text-body text-ink-700', className)}>
      <span>{home.hero.beginner}</span>
      <GuestEntryButton label={home.heroLesson.beginnerLink} variant="ghost" size="sm" next={firstSteps} trail buttonClassName={TEXT_LINK} />
    </div>
  )
}

// Straight into the course, for who does not want to play the lesson on this page.
function CourseLine({ home, firstLesson, className }: { home: HomeText; firstLesson: string | undefined; className: string }) {
  return (
    <div className={cn('flex-wrap items-center gap-x-1.5 text-body text-ink-700', className)}>
      <span>{home.hero.free}</span>
      <GuestEntryButton label={home.hero.enter} variant="ghost" size="sm" next={firstLesson} buttonClassName={TEXT_LINK} />
    </div>
  )
}

// For someone who already plays online: down to the reading of their own games, on this same page.
function PlayerLine({ home, className }: { home: HomeText; className?: string }) {
  return (
    <p className={cn('flex-wrap items-center gap-x-1.5 text-body text-ink-700', className)}>
      <span>{home.hero.player}</span>
      <a href="#diagnostico" className="inline-flex min-h-11 items-center px-1 font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">{home.hero.playerLink}</a>
    </p>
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
          <CourseLine home={home} firstLesson={firstLesson} className="-my-2 flex lg:hidden" />
          <PlayerLine home={home} className="hidden lg:flex" />
          {firstSteps && <BeginnerLine home={home} firstSteps={firstSteps} className="hidden lg:flex" />}
        </div>
      </div>
      <GuestDoor href={closing.url} door={closing.door}>
        <HeroLesson
          className="mt-2 sm:mt-4"
          nextUrl={closing.url}
          nextLabel={closing.label}
          invite={
            <GuestSaveInvite t={{ ...guest, saveBody: home.heroLesson.saveBody }} next={demoNext ?? firstLesson ?? '/openings'} />
          }
        />
      </GuestDoor>
      {/* Below the lesson, so the board and its button come first; beside the title once there is room. */}
      <div className="mt-3 flex flex-col items-center">
        <PlayerLine home={home} className="flex justify-center lg:hidden" />
        {firstSteps && <BeginnerLine home={home} firstSteps={firstSteps} className="flex justify-center lg:hidden" />}
        <CourseLine home={home} firstLesson={firstLesson} className="hidden justify-center lg:flex" />
      </div>
    </section>
  )
}
