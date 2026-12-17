import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { STYLE_QUIZ, type BoardQuestion, type OpeningCover, type OpeningSummary } from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { arrangeShelf, shelfCover } from "@/lib/bookshelf";
import { courseName } from "@/lib/course-name";
import { entryLessonPath, tutorialPath } from "@/lib/first-visit";
import DemoSection from "@/components/chess/DemoSection";
import { MiniBoard } from "@/components/chess/MiniBoard";
import { Bookshelf } from "@/components/landing/Bookshelf";
import { ReturnSlipSection } from "@/components/landing/ReturnSlip";
import { LessonHero } from "@/components/landing/LessonHeroes";
import { parseHeroVariant, type HeroVariant } from "@/lib/hero-variant";
import { BrandLogo, buttonClasses } from "@/components/ui";
import { PublicHeader, publicHeaderLink } from "@/components/layout/PublicHeader";
import { GuestEntryButton } from "@/components/GuestButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import DiagnosisForm from "@/app/diagnostico/DiagnosisForm";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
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

const BOARD_QUESTIONS = STYLE_QUIZ.filter((q): q is BoardQuestion => q.kind === "board");

type HomeSearch = Promise<{ hero?: string | string[] }>;

// The first screens under study (?hero=a|b|c) are for comparing, not for search engines.
export async function generateMetadata({ searchParams }: { searchParams: HomeSearch }): Promise<Metadata> {
  return parseHeroVariant((await searchParams).hero) ? { robots: { index: false, follow: false } } : {};
}

// No loading.tsx here (nor at the root, which would wrap this page): the landing is sent in one
// piece, so the phone paints the hero as soon as it arrives instead of after the whole page.
export default async function Home({ searchParams }: { searchParams: HomeSearch }) {
  // The landing page is for visitors; a signed-in user goes straight to the app.
  if (await getSession()) redirect("/painel");
  const variant: HeroVariant | null = parseHeroVariant((await searchParams).hero);

  const [{ t, locale }, { openings, covers }] = await Promise.all([getI18n(), catalog()]);
  const home = t.home;
  const shelf = arrangeShelf(openings, locale);
  const coverById = new Map(covers.map((cover) => [cover.openingId, shelfCover(cover)]));
  const featured = shelf.featured;
  // The main button plays the first lesson of the entry book, guided, with no screen between;
  // the one who does not know the moves yet gets the tutorial's first lesson instead.
  const firstLesson = entryLessonPath(shelf.books, locale);
  const firstSteps = tutorialPath(shelf.books, locale);

  // "15 lições" in the lead only when every course on the shelf has that many.
  const counts = new Set(shelf.inLocale.map((c) => c.lessons.length));
  const lead =
    counts.size === 1
      ? format(home.hero.leadCount, { lessons: plural(locale, [...counts][0], home.shelf.lessons) })
      : home.hero.lead;
  const [titleBefore, titleAfter] = home.hero.title.split("{play}");

  return (
    <div className="landing bookshop min-h-screen bg-(--wall) text-ink-900 font-body">
      {/* The first paint waits until the parser reaches the demo, past the hero and the shelf:
          painting a half-arrived header or book and then completing it would shift the layout.
          React hoists this into <head>; browsers without rel=expect just paint as they parse. */}
      <link rel="expect" href={variant ? "#hero-licao" : "#demo"} blocking="render" />
      <Header t={home} />

      <main id="conteudo">
        {/* Under study: the first screen opens on the real lesson; the shelf moves just under it
            and the demo further down, now the hero, leaves the page. */}
        {variant && (
          <>
            <LessonHero
              variant={variant}
              home={home}
              locale={locale}
              books={shelf.books}
              covers={coverById}
              firstLesson={firstLesson}
              firstSteps={firstSteps}
            />
            {/* C keeps a small shelf beside the lesson on a computer; on a phone it comes here. */}
            {shelf.books.length > 0 && (
              <div id="estante" className={`scroll-mt-4 pt-10 sm:pt-14 ${variant === "c" ? "lg:hidden" : ""}`}>
                <Bookshelf shelf={shelf} covers={coverById} locale={locale} t={home.shelf} />
              </div>
            )}
          </>
        )}
        {!variant && (<>
        <section aria-labelledby="titulo" className="pt-12 sm:pt-[70px] text-center">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <h1 id="titulo" className="font-display font-medium text-[40px] sm:text-[56px] lg:text-[68px] leading-[1.03] tracking-[-0.01em] max-w-[900px] mx-auto text-ink-900">
              {titleBefore}
              <em className="text-(--title-em)">{home.hero.play}</em>
              {titleAfter}
            </h1>
            <p className="mt-5 sm:mt-6 mx-auto max-w-[640px] font-display text-[19px] sm:text-[22px] leading-relaxed text-ink-700">{lead}</p>
            <div className="mt-7 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-[18px]">
              <GuestEntryButton
                label={home.hero.open}
                variant="primary"
                size="lg"
                next={firstLesson}
                guided
                buttonClassName="w-full sm:w-auto"
              />
              <p className="text-[16px] leading-snug text-ink-600 text-center sm:text-left">
                {home.hero.free}
              </p>
            </div>
            {/* For someone who never played: the first lesson of the beginner trail, guided, with
                no sign-up; its end leads to the trail ("do zero aos 1000"). */}
            {firstSteps && (
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-2 text-body text-ink-700">
                <span className="font-semibold">{home.hero.beginner}</span>
                <GuestEntryButton
                  label={home.hero.beginnerLink}
                  variant="ghost"
                  size="sm"
                  next={firstSteps}
                  trail
                  buttonClassName="min-h-11 px-1.5! text-body! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!"
                />
              </div>
            )}
          </div>
          {shelf.books.length > 0 && (
            <div id="estante" className="scroll-mt-4">
              <Bookshelf shelf={shelf} covers={coverById} locale={locale} t={home.shelf} />
            </div>
          )}
        </section>

        {/* The three steps (choose, play, review) repeated the lead above the button: out. */}
        <div className="below-fold pt-16 sm:pt-24">
          <DemoSection
            caption={home.demo.caption}
            intro={
              <>
                <h2 className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.06] tracking-[-0.01em] text-ink-900">
                  {home.demo.title}
                </h2>
                <p className="mt-4 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed max-w-[34rem]">
                  {format(home.demo.lead, { next: t.chess.coach.nextMove })}
                </p>
              </>
            }
            actions={
              <div>
                <div className="flex flex-wrap gap-2.5">
                  <GuestEntryButton label={home.closing.guest} size="md" />
                  <Link href="/register" className={buttonClasses({ variant: "secondary", size: "md" })}>
                    {home.closing.register}
                  </Link>
                </div>
                <p className="mt-2.5 text-caption text-ink-600">{home.demo.guestNote}</p>
              </div>
            }
          />
        </div>
        </>)}

        <DiagnosisSection t={home} />

        <ReturnSlipSection book={featured ? courseName(featured.name) : null} locale={locale} t={home.schedule} />

        <BooksellerSection home={home} quiz={t.quiz} locale={locale} />

        <Closing t={home} />
      </main>

      <footer className="border-t border-(--wall-rule)">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[16px] text-ink-600">
          <BrandLogo className="h-7" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-display italic text-caption">{home.closing.colophon}</span>
            <Link href="/licencas" className="underline underline-offset-2 hover:text-ink-900">{t.licenses.title}</Link>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  );
}

// The shop sign on walnut: the name on the left; the page's sections, the language and the way in
// on the right.
function Header({ t }: { t: HomeText }) {
  return (
    <PublicHeader homeLabel={t.header.home}>
      <nav aria-label={t.header.nav} className="hidden md:flex items-center gap-1 lg:gap-3">
        <a href="#estante" className={publicHeaderLink}>{t.header.shelf}</a>
        <a href="#diagnostico" className={publicHeaderLink}>{t.header.diagnosis}</a>
        <a href="#quiz" className={publicHeaderLink}>{t.header.quiz}</a>
      </nav>
      <Link href="/login" className={`${publicHeaderLink} font-semibold`}>{t.header.login}</Link>
    </PublicHeader>
  );
}

// Version 3's block: the question, the form that runs the real diagnosis, and a real card.
async function DiagnosisSection({ t }: { t: HomeText }) {
  const { locale } = await getI18n();
  const text = t.diagnosis;
  return (
    <section id="diagnostico" aria-labelledby="diagnostico-titulo" className="below-fold scroll-mt-4 border-t border-(--wall-rule)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 grid grid-cols-1 lg:grid-cols-[5fr_7fr] gap-x-14 gap-y-12 items-center">
        <div>
          <h2 id="diagnostico-titulo" className="font-display font-medium text-[40px] sm:text-[56px] leading-[1.02] tracking-[-0.01em] text-ink-900">
            {text.title}
          </h2>
          <p className="mt-5 font-display text-[19px] sm:text-[21px] leading-relaxed text-ink-700 max-w-[30rem]">{text.lead}</p>
          <DiagnosisForm platform="lichess" username="" />
        </div>
        <figure className="relative">
          <span className="absolute -top-3.5 left-5 z-[1] rounded-[4px] border border-border-default bg-surface-card px-3 py-1 text-caption font-medium text-ink-700">
            {text.example}
          </span>
          <Link href="/diagnostico/lichess/EricRosen" className="block rounded-[3px] bg-[#fbfbfa] p-2 sm:p-3 shadow-(--shadow-stack) no-underline">
            {/* A plain <img>: the card is already the right size and the format of the web. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/landing/diagnostico-ericrosen-${locale}.webp`}
              alt={text.cardAlt}
              width={1200}
              height={630}
              loading="lazy"
              decoding="async"
              className="block w-full h-auto rounded-[8px]"
            />
          </Link>
          <figcaption className="mt-3 text-[16px] text-ink-600 leading-relaxed">
            {text.cardCaption}{" "}
            <Link href="/diagnostico/lichess/EricRosen" className="link-pen">
              {text.seeFull}
            </Link>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

// "Ask the bookseller": the style quiz, with three of the champions' positions it really asks about.
function BooksellerSection({ home, quiz, locale }: { home: HomeText; quiz: Messages["quiz"]; locale: Locale }) {
  const text = home.bookseller;
  return (
    <section id="quiz" aria-labelledby="quiz-titulo" className="below-fold scroll-mt-4 border-t border-(--wall-rule)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
        <div className="text-center">
          <h2 id="quiz-titulo" className="font-display font-medium text-[34px] sm:text-[46px] leading-[1.08] text-ink-900">{text.title}</h2>
          <p className="mt-3 font-display text-[19px] text-ink-700">{text.lead}</p>
        </div>
        <div className="mt-10 sm:mt-12 mx-auto max-w-[920px] -rotate-[0.6deg] motion-reduce:rotate-0 rounded-[3px] bg-(--slip) p-6 sm:p-9 shadow-xl grid grid-cols-1 md:grid-cols-[1fr_1.25fr] gap-8 items-center">
          <div>
            <h3 className="font-display font-medium text-[28px] sm:text-[32px] leading-[1.1] text-ink-900">{text.quizTitle}</h3>
            <p className="mt-3 font-display text-[18px] leading-relaxed text-ink-700">
              {format(text.quizText, { questions: formatNumber(locale, STYLE_QUIZ.length), boards: formatNumber(locale, BOARD_QUESTIONS.length) })}
            </p>
            <Link href="/quiz" className={buttonClasses({ size: "lg", className: "mt-6" })}>
              {text.quizLink}
            </Link>
          </div>
          <ul className="grid grid-cols-3 gap-3">
            {BOARD_QUESTIONS.slice(0, 3).map((question) => {
              const credit = (quiz.questions as Record<string, { short?: string }>)[question.id]?.short ?? "";
              return (
                <li key={question.id} className="text-caption leading-snug text-(--slip-ink) font-medium">
                  <MiniBoard
                    fen={question.fen}
                    orientation={question.sideToMove === "b" ? "black" : "white"}
                    label={credit}
                    className="mb-2 rounded-none border-[3px]"
                  />
                  {credit}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}

// The open door, on the walnut of the shelf.
function Closing({ t }: { t: HomeText }) {
  return (
    <section aria-labelledby="fecho" className="below-fold on-wood mt-8 bg-(--closing) text-(--closing-ink) text-center">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 sm:py-24">
        <h2 id="fecho" className="font-display font-medium text-[38px] sm:text-[58px] leading-[1.05] text-(--closing-ink)">{t.closing.title}</h2>
        <p className="mt-4 mx-auto max-w-[560px] font-display text-[18px] sm:text-[20px] leading-relaxed text-(--closing-mute)">{t.closing.lead}</p>
        <div className="mt-8 flex flex-col sm:flex-row justify-center gap-3">
          <GuestEntryButton label={t.closing.guest} variant="primary" size="lg" />
          <Link
            href="/register"
            className={buttonClasses({
              variant: "ghost",
              size: "lg",
              className: "border border-(--closing-mute) text-(--closing-ink)! hover:text-(--closing-ink)! hover:bg-white/10!",
            })}
          >
            {t.closing.register}
          </Link>
        </div>
      </div>
    </section>
  );
}
