import Link from "next/link";
import { redirect } from "next/navigation";
import { STYLE_QUIZ, type BoardQuestion, type OpeningCover, type OpeningSummary } from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { arrangeShelf, shelfCover } from "@/lib/bookshelf";
import { courseName } from "@/lib/course-name";
import { firstLessonPath } from "@/lib/first-visit";
import DemoSection from "@/components/chess/DemoSection";
import { MiniBoard } from "@/components/chess/MiniBoard";
import { Bookshelf } from "@/components/landing/Bookshelf";
import { ReturnSlipSection } from "@/components/landing/ReturnSlip";
import { BrandLogo, BrandSymbol, buttonClasses } from "@/components/ui";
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

// No loading.tsx here (nor at the root, which would wrap this page): the landing is sent in one
// piece, so the phone paints the hero as soon as it arrives instead of after the whole page.
export default async function Home() {
  // The landing page is for visitors; a signed-in user goes straight to the app.
  if (await getSession()) redirect("/painel");

  const [{ t, locale }, { openings, covers }] = await Promise.all([getI18n(), catalog()]);
  const home = t.home;
  const shelf = arrangeShelf(openings, locale);
  const coverById = new Map(covers.map((cover) => [cover.openingId, shelfCover(cover)]));
  const featured = shelf.featured;
  // The main button plays the first lesson of the first book, guided, with no screen between;
  // the one who does not know the moves yet gets the tutorial's first lesson instead.
  const firstLesson = firstLessonPath(featured);
  const tutorial = shelf.books.find((book) => book.isTutorial) ?? null;
  const firstSteps = firstLessonPath(tutorial);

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
      <link rel="expect" href="#demo" blocking="render" />
      <Header t={home} />

      <main id="conteudo">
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
              <p className="text-[14px] leading-snug text-ink-500 text-center sm:text-left">
                {home.hero.free}
                <br className="hidden sm:block" /> {home.hero.freeHow}
              </p>
            </div>
            {firstSteps && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-1.5 text-[14px] text-ink-500">
                <span>{home.hero.beginner}</span>
                <GuestEntryButton
                  label={home.hero.beginnerLink}
                  variant="ghost"
                  size="sm"
                  next={firstSteps}
                  guided
                  buttonClassName="min-h-11 sm:min-h-8 px-1.5! text-[14px]! font-semibold text-accent! underline underline-offset-4 hover:bg-transparent! hover:text-accent-hover!"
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
                <p className="mt-2.5 text-[13px] text-ink-500">{home.demo.guestNote}</p>
              </div>
            }
          />
        </div>

        <DiagnosisSection t={home} />

        <ReturnSlipSection book={featured ? courseName(featured.name) : null} locale={locale} t={home.schedule} />

        <BooksellerSection home={home} quiz={t.quiz} locale={locale} />

        <Closing t={home} />
      </main>

      <footer className="border-t border-(--wall-rule)">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-[14px] text-ink-500">
          <BrandLogo className="h-7" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="font-display italic text-[15px]">{home.closing.colophon}</span>
            <LanguageSwitcher />
          </div>
        </div>
      </footer>
    </div>
  );
}

// The shop sign: sections on the left, the name in the middle, language and login on the right.
function Header({ t }: { t: HomeText }) {
  const link = "text-[14.5px] font-medium text-ink-700 hover:text-ink-900 no-underline rounded-[6px] focus-visible:outline-2 focus-visible:outline-accent";
  return (
    <header className="border-b border-(--wall-rule)">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 md:h-[76px] grid grid-cols-[auto_1fr] md:grid-cols-[1fr_auto_1fr] items-center gap-3">
        <nav aria-label={t.header.nav} className="hidden md:flex items-center gap-6">
          <a href="#estante" className={link}>{t.header.shelf}</a>
          <a href="#diagnostico" className={link}>{t.header.diagnosis}</a>
          <a href="#quiz" className={link}>{t.header.quiz}</a>
        </nav>
        <Link href="/" aria-label={t.header.home} className="no-underline flex flex-col items-start md:items-center">
          <BrandLogo className="h-7 md:h-[34px] max-[359px]:hidden" />
          <BrandSymbol className="h-9 w-9 min-[360px]:hidden" />
          <span className="hidden md:block mt-1 font-display italic text-[13.5px] text-ink-500">{t.header.tagline}</span>
        </Link>
        <div className="flex items-center justify-end gap-2 sm:gap-4">
          <LanguageSwitcher />
          <Link href="/login" className={`${link} px-2 py-1.5`}>{t.header.login}</Link>
        </div>
      </div>
    </header>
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
          <span className="absolute -top-3.5 left-5 z-[1] rounded-full border border-border-default bg-surface-card px-3 py-1 text-[13px] font-medium text-ink-700">
            {text.example}
          </span>
          <Link href="/diagnostico/lichess/EricRosen" className="block rounded-[14px] border border-border-default bg-[#fbfbfa] p-2 sm:p-3 shadow-lg no-underline focus-visible:outline-3 focus-visible:outline-accent">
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
          <figcaption className="mt-3 text-[14px] text-ink-500 leading-relaxed">
            {text.cardCaption}{" "}
            <Link href="/diagnostico/lichess/EricRosen" className="font-semibold text-accent hover:underline underline-offset-4">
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
                <li key={question.id} className="text-[12.5px] leading-snug text-(--slip-ink) font-medium">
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
