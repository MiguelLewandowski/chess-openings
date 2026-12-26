import Link from "next/link";
import { redirect } from "next/navigation";
import type { OpeningCover, OpeningSummary } from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { arrangeShelf, shelfCover } from "@/lib/bookshelf";
import { courseName } from "@/lib/course-name";
import { demoCourseNextLesson, entryLessonPath, tutorialPath } from "@/lib/first-visit";
import { DiagnosisExample } from "@/components/landing/DiagnosisExample";
import { Bookshelf } from "@/components/landing/Bookshelf";
import { ReturnSlip } from "@/components/landing/ReturnSlip";
import { LandingHero } from "@/components/landing/LandingHero";
import { BrandLogo, buttonClasses } from "@/components/ui";
import { PublicHeader, publicHeaderLink } from "@/components/layout/PublicHeader";
import { GuestEntryButton } from "@/components/GuestButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LegalLinks } from "@/components/legal/LegalLinks";
import DiagnosisForm from "@/app/diagnostico/DiagnosisForm";
import { ClientMessages } from "@/i18n/ClientMessages";
import { getI18n } from "@/i18n/server";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";

type HomeText = Messages["home"];

// The landing page must render even with the API down: the shelf is a bonus, not the page.
async function catalog(): Promise<{ openings: OpeningSummary[]; covers: OpeningCover[] }> {
  const [openings, covers] = await Promise.all([
    apiClient.openings.findAll().catch(() => [] as OpeningSummary[]),
    apiClient.openings.covers().catch(() => [] as OpeningCover[]),
  ]);
  return { openings, covers };
}

// No loading.tsx here (nor at the root, which would wrap this page): the landing is sent in one
// piece, so the phone paints the hero as soon as it arrives instead of after the whole page.
export default async function Home() {
  // The landing page is for visitors; a signed-in user goes straight to the app.
  if (await getSession()) redirect("/painel");

  const [{ t, locale }, { openings, covers }] = await Promise.all([getI18n(), catalog()]);
  const home = t.home;
  const shelf = arrangeShelf(openings, locale);
  const coverById = new Map(openings.map((course) => [course.id, shelfCover(covers.find((cover) => cover.openingId === course.id), course.language)]));
  const startFenById = new Map(covers.map((cover) => [cover.openingId, cover.initialFen]));
  const featured = shelf.featured;
  // The main button plays the first lesson of the entry book, with no screen between;
  // the one who does not know the moves yet gets the tutorial's first lesson instead.
  const firstLesson = entryLessonPath(shelf.books, locale);
  const firstSteps = tutorialPath(shelf.books, locale);

  return (
    <ClientMessages areas={["auth", "board", "chess", "habit", "home", "legal", "lesson", "pawn", "play", "trail"]}>
    <div className="landing bookshop min-h-screen bg-(--wall) text-ink-900 font-body">
      {/* The first paint waits until the parser reaches the closing, past the hero and the
          shelf: painting a half-arrived lesson or book and then completing it would shift the
          layout. React hoists this into <head>; browsers without rel=expect just paint as they parse. */}
      <link rel="expect" href="#fecho" blocking="render" />
      <Header t={home} />

      <main id="conteudo">
        {/* The first screen is the real lesson, played right there; the reading of one's own games and the shelf follow under it. */}
        <LandingHero
          home={home}
          guest={t.common.guest}
          firstLesson={firstLesson}
          firstSteps={firstSteps}
          demoNext={demoCourseNextLesson(shelf.books, locale)}
        />

        <DiagnosisSection t={home} />

        {shelf.books.length > 0 && (
          <div id="estante" className="after-first-paint scroll-mt-4 pt-10 sm:pt-14">
            <Bookshelf shelf={shelf} covers={coverById} startFens={startFenById} locale={locale} t={home.shelf} />
            <p className="mt-6 px-4 text-center font-display text-body text-ink-700">
              {home.shelf.quizAsk}{" "}
              <Link href="/quiz" className="inline-block py-2 font-semibold text-accent underline underline-offset-4 hover:text-accent-hover">
                {home.shelf.quizLink}
              </Link>
            </p>
          </div>
        )}

        <Closing home={home} firstLesson={firstLesson} book={featured ? courseName(featured.name) : null} locale={locale} />
      </main>

      <footer className="border-t border-(--wall-rule)">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-caption text-ink-600">
          <BrandLogo className="h-7" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-display italic text-caption">{home.closing.colophon}</span>
            <LegalLinks t={t} />
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
    </ClientMessages>
  );
}

// The shop sign on walnut: the name on the left; the page's sections, the language and the way in
// on the right.
function Header({ t }: { t: HomeText }) {
  return (
    <PublicHeader homeLabel={t.header.home}>
      <nav aria-label={t.header.nav} className="hidden md:flex items-center gap-1 lg:gap-3">
        <a href="#diagnostico" className={publicHeaderLink}>{t.header.diagnosis}</a>
        <a href="#estante" className={publicHeaderLink}>{t.header.shelf}</a>
        <Link href="/quiz" className={publicHeaderLink}>{t.header.quiz}</Link>
      </nav>
      <Link href="/login" className={`${publicHeaderLink} font-semibold`}>{t.header.login}</Link>
    </PublicHeader>
  );
}

// The question, the form that runs the real diagnosis, and what it answers for an invented player.
function DiagnosisSection({ t }: { t: HomeText }) {
  const text = t.diagnosis;
  return (
    <section id="diagnostico" aria-labelledby="diagnostico-titulo" className="scroll-mt-4 mt-10 sm:mt-14 border-t border-(--wall-rule)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-x-14 gap-y-10 items-center">
        <div>
          <h2 id="diagnostico-titulo" className="font-display font-medium text-title sm:text-display leading-[1.04] tracking-[-0.01em] text-ink-900">
            {text.title}
          </h2>
          <p className="mt-4 font-display text-body sm:text-sub leading-relaxed text-ink-700 max-w-[30rem]">{text.lead}</p>
          <DiagnosisForm platform="lichess" username="" />
        </div>
        <DiagnosisExample example={text.example} note={text.exampleNote} />
      </div>
    </section>
  );
}

// What sets the house apart, as a return slip on the walnut, and the way in.
function Closing({ home, firstLesson, book, locale }: { home: HomeText; firstLesson: string | undefined; book: string | null; locale: Locale }) {
  const t = home.closing;
  return (
    <section aria-labelledby="fecho" className="on-wood bg-(--closing) text-(--closing-ink)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 grid grid-cols-1 lg:grid-cols-[1fr_430px] gap-x-16 gap-y-9 items-center">
        <div>
          <h2 id="fecho" className="font-display font-medium text-title sm:text-display leading-[1.06] text-(--closing-ink) text-balance max-w-[18ch]">{t.title}</h2>
          <p className="mt-4 max-w-[34ch] font-display text-body sm:text-sub leading-relaxed text-(--closing-mute)">{t.lead}</p>
          <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
            <GuestEntryButton label={home.hero.open} variant="primary" size="lg" next={firstLesson} buttonClassName="w-full sm:w-auto" />
            <Link
              href="/register"
              className={buttonClasses({
                variant: "ghost",
                size: "lg",
                className: "text-(--closing-ink)! hover:bg-white/10!",
              })}
            >
              {t.register}
            </Link>
          </div>
        </div>
        <ReturnSlip book={book} locale={locale} t={home.schedule} />
      </div>
    </section>
  );
}
