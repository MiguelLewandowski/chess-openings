import Link from "next/link";
import { redirect } from "next/navigation";
import {
  MATURE_INTERVAL_DAYS,
  PRACTICE_PENALTY,
  practiceQuality,
  type OpeningSummary,
  type PracticeAttempt,
} from "@chess-openings/domain";
import { apiClient } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { formatDayList, reviewSchedule, reviewsToMaster } from "@/lib/review-schedule";
import { lessonTitleParts } from "@/lib/lesson-title";
import DemoSection from "@/components/chess/DemoSection";
import { Badge, BrandLogo, BrandSymbol, buttonClasses } from "@/components/ui";
import { GuestEntryButton } from "@/components/GuestButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import { messagesFor, type Messages } from "@/i18n/messages";
import { splitByLanguage } from "@/lib/course-language";
import { COURSE_LANGUAGE_BADGE } from "@/lib/course-cover";
import { branchToLanguage, sanToLanguage } from "@/lib/notation-words";

type HomeText = Messages["home"];

// Every number on this page comes from the domain's own rules (SM-2 and the practice score),
// and the lesson list comes from the API, so the page cannot promise something the app does
// not do.
type ScoreLabel = "noMistakes" | "oneMistake" | "oneRevealed" | "mistakeAndRevealed";
const SCORE_EXAMPLES: { label: ScoreLabel; attempt: PracticeAttempt }[] = [
  { label: "noMistakes", attempt: { mistakes: 0, pieceHints: 0, revealedMoves: 0 } },
  { label: "oneMistake", attempt: { mistakes: 1, pieceHints: 0, revealedMoves: 0 } },
  { label: "oneRevealed", attempt: { mistakes: 0, pieceHints: 0, revealedMoves: 1 } },
  { label: "mistakeAndRevealed", attempt: { mistakes: 1, pieceHints: 0, revealedMoves: 1 } },
];

const PERFECT = reviewSchedule(5, 4);

// The landing page must render even with the API down: the catalog is a bonus, not the page.
async function publishedOpenings(): Promise<OpeningSummary[]> {
  try {
    return await apiClient.openings.findAll();
  } catch {
    return [];
  }
}

export default async function Home() {
  // The landing page is for visitors; a signed-in user goes straight to the app.
  if (await getSession()) redirect("/profile");

  const { t, locale } = await getI18n();
  // Courses in the visitor's language; the others in a section of their own at the end, each
  // written in its language (never mixed with the interface's).
  const { own: openings, others } = splitByLanguage(await publishedOpenings(), locale);
  const [titleBefore, titleAfter] = t.home.hero.title.split("{move}");

  return (
    <div className="min-h-screen bg-surface-app text-ink-900 font-body">
      <header className="border-b border-border-subtle bg-surface-card/90 backdrop-blur-md sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 no-underline" aria-label={t.home.header.home}>
            {/* Under 480px the wordmark, the language and both buttons do not fit on one line
                (English and Spanish buttons are longer): the CP alone. Under 360px the language
                also shows as its icon only. */}
            <BrandLogo className="h-8 sm:h-9 max-[479px]:hidden" />
            <BrandSymbol className="h-9 w-9 min-[480px]:hidden" />
          </Link>
          <nav className="flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher className="max-[359px]:[&>span]:hidden" />
            <Link href="/login" className={buttonClasses({ variant: "ghost", size: "sm", className: "whitespace-nowrap" })}>
              {t.home.header.login}
            </Link>
            <Link href="/register" className={buttonClasses({ size: "sm", className: "whitespace-nowrap" })}>
              {t.home.header.register}
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <DemoSection
          intro={
            <>
              <h1 className="font-display italic font-medium text-[38px] sm:text-[50px] leading-[1.02] tracking-[-0.01em] text-ink-900">
                {titleBefore}
                <span className="moves">2.{sanToLanguage("Bc4", locale)}</span>
                {titleAfter}
              </h1>
              <p className="mt-4 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed max-w-[34rem]">
                {format(t.home.hero.lead, { next: t.chess.coach.nextMove })}
              </p>
            </>
          }
          actions={
            <div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <Link href="/register" className={buttonClasses({ size: "lg" })}>
                  {t.home.hero.registerFree}
                </Link>
                <GuestEntryButton label={t.home.hero.guest} size="lg" />
              </div>
              <p className="mt-2.5 text-[13px] text-ink-500">{t.home.hero.guestNote}</p>
              <p className="mt-5 text-[15px] text-ink-700">
                {t.home.hero.diagnosisQuestion}{" "}
                <Link href="/diagnostico" className="font-semibold text-accent hover:underline underline-offset-4">
                  {t.home.hero.diagnosisLink}
                </Link>
              </p>
              <p className="mt-2 text-[15px] text-ink-700">
                {t.quiz.entry.question}{" "}
                <Link href="/quiz" className="font-semibold text-accent hover:underline underline-offset-4">
                  {t.quiz.entry.link}
                </Link>
              </p>
            </div>
          }
        />

        <ScheduleSection example={firstLine(openings)} t={t.home} locale={locale} />

        {openings.length + others.length > 0 && (
          <CatalogSection openings={openings} others={others} otherLanguages={t.common.courseLanguage.otherLanguages} t={t.home} locale={locale} />
        )}
      </main>

      <footer className="border-t border-border-subtle">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 text-[13px] text-ink-500">
          <BrandLogo className="h-8" />
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link href="/login" className="text-ink-600 hover:text-ink-900 transition-colors">
              {t.home.header.login}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

// How the grade of a practice run becomes the next review date, with the real SM-2 numbers.
function ScheduleSection({ example, t, locale }: { example: string | null; t: HomeText; locale: Locale }) {
  const s = t.schedule;
  return (
    <section className="border-t border-border-subtle bg-surface-card">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-8">
        <div className="lg:col-span-5">
          <h2 className="font-display font-semibold text-[30px] sm:text-[38px] leading-[1.08] text-ink-900">
            {s.title}
          </h2>
          <p className="mt-5 text-[16px] text-ink-700 leading-relaxed">
            {format(s.perfect, {
              example: example ? format(s.exampleLesson, { name: example }) : s.exampleLine,
              days: formatDayList(PERFECT.slice(1), locale, s.days),
            })}
          </p>
          <p className="mt-4 text-[15px] text-ink-500 leading-relaxed">
            {format(s.mastered, {
              days: formatNumber(locale, MATURE_INTERVAL_DAYS),
              count: formatNumber(locale, reviewsToMaster(5) ?? 0),
            })}
          </p>
        </div>

        <div className="lg:col-span-7 lg:pt-2">
          <table className="w-full text-left text-[15px]">
            <caption className="sr-only">{s.caption}</caption>
            <thead className="text-[13px] text-ink-500 border-b border-ink-900">
              <tr>
                <th scope="col" className="py-2.5 pr-3 font-semibold">{s.howItWent}</th>
                <th scope="col" className="py-2.5 px-3 font-semibold">{s.grade}</th>
                <th scope="col" className="py-2.5 pl-3 font-semibold">{s.returnsIn}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {SCORE_EXAMPLES.map(({ label, attempt }) => {
                const quality = practiceQuality(attempt);
                return (
                  <tr key={label} className="align-baseline">
                    <td className="py-4 pr-3 text-ink-900">{s[label]}</td>
                    <td className="py-4 px-3 font-display text-[24px] leading-none text-ink-900 oldstyle-nums">{quality}</td>
                    <td className="py-4 pl-3 text-ink-700">
                      {quality >= 3 ? (
                        <span className="moves">{formatDayList(reviewSchedule(quality, 4), locale, s.days)}</span>
                      ) : (
                        s.untilRight
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-4 text-[13px] text-ink-500 leading-relaxed">
            {format(s.penalties, {
              mistake: formatNumber(locale, PRACTICE_PENALTY.mistake),
              pieceHint: formatNumber(locale, PRACTICE_PENALTY.pieceHint),
              revealed: formatNumber(locale, PRACTICE_PENALTY.revealedMove),
            })}
          </p>
        </div>
      </div>
    </section>
  );
}

// The lessons published today, set like a book's table of contents: one opening per block,
// its lessons grouped by the opponent's reply.
function CatalogSection({
  openings,
  others,
  otherLanguages,
  t,
  locale,
}: {
  openings: OpeningSummary[];
  others: OpeningSummary[];
  otherLanguages: string;
  t: HomeText;
  locale: Locale;
}) {
  return (
    <section className="border-t border-border-subtle">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20 pb-20 sm:pb-28">
        <h2 className="font-display font-semibold text-[30px] sm:text-[38px] leading-[1.08] text-ink-900 max-w-2xl">
          {t.catalog.title}
        </h2>
        <p className="mt-4 text-[16px] text-ink-700 leading-relaxed max-w-2xl">{t.catalog.lead}</p>

        <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-14">
          {/* Courses first; the tutorial is for whoever still needs it. */}
          {[...openings.filter((o) => !o.isTutorial), ...openings.filter((o) => o.isTutorial)].map((opening) => (
            <OpeningContents key={opening.id} opening={opening} t={t} locale={locale} />
          ))}
        </div>

        {others.length > 0 && (
          <div className={openings.length > 0 ? "mt-16 pt-10 border-t border-border-default" : "mt-12"}>
            <h3 className="font-display font-semibold text-[24px] sm:text-[28px] text-ink-900">{otherLanguages}</h3>
            <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-x-12 gap-y-14">
              {others.map((opening) => (
                <OpeningContents key={opening.id} opening={opening} t={messagesFor(opening.language).home} locale={opening.language} languageBadge />
              ))}
            </div>
          </div>
        )}

        <div className="mt-16 pt-8 border-t border-border-default flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
          <p className="font-display italic text-[22px] sm:text-[24px] leading-snug text-ink-900 flex-1">
            {startHint(openings, t)}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link href="/register" className={buttonClasses({ size: "lg" })}>
              {t.catalog.registerFree}
            </Link>
            <Link href="/login" className={buttonClasses({ variant: "secondary", size: "lg" })}>
              {t.catalog.login}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

type LessonGroup = { branch: string | null; names: { id: string; name: string; moves: string | null; isMoves: boolean }[] };

// The first lesson of the first opening (not the tutorial), named the way the track names it:
// "Variante da Troca", or the moves when the chapter has no name.
function firstLesson(openings: OpeningSummary[]): { opening: OpeningSummary; name: string } | null {
  const opening = openings.find((o) => !o.isTutorial && o.lessons.length > 0);
  if (!opening) return null;
  const lesson = [...opening.lessons].sort((a, b) => a.order - b.order)[0];
  return { opening, name: lessonTitleParts(lesson.title, opening.name).name };
}

function firstLine(openings: OpeningSummary[]): string | null {
  const first = firstLesson(openings);
  return first ? first.name : null;
}

function startHint(openings: OpeningSummary[], t: HomeText): string {
  const first = firstLesson(openings);
  const tutorial = openings.find((o) => o.isTutorial);
  if (first && tutorial) return format(t.catalog.startBoth, { lesson: first.name, tutorial: tutorial.name.split(":")[0] });
  if (first) return format(t.catalog.startLesson, { lesson: first.name });
  return t.catalog.startFirst;
}

function groupByBranch(opening: OpeningSummary): LessonGroup[] {
  const groups: LessonGroup[] = [];
  for (const lesson of [...opening.lessons].sort((a, b) => a.order - b.order)) {
    const { name, moves } = lessonTitleParts(lesson.title, opening.name);
    let group = groups.find((g) => g.branch === lesson.branch);
    if (!group) {
      group = { branch: lesson.branch, names: [] };
      groups.push(group);
    }
    group.names.push({ id: lesson.id, name, moves, isMoves: !moves && /^\d/.test(name) });
  }
  return groups;
}

// `t` and `locale` are the course's language for a course in another one: its block reads in a
// single language, title, counts and "Against" included.
function OpeningContents({ opening, t, locale, languageBadge = false }: { opening: OpeningSummary; t: HomeText; locale: Locale; languageBadge?: boolean }) {
  const groups = groupByBranch(opening);
  const total = opening.lessons.length;
  const branched = groups.some((g) => g.branch !== null);

  return (
    <article lang={opening.language} className={branched ? "lg:col-span-8" : "lg:col-span-4"}>
      {languageBadge && (
        <Badge className="mb-2">{COURSE_LANGUAGE_BADGE[opening.language]}</Badge>
      )}
      <h3 className="font-display font-semibold text-[24px] leading-tight text-ink-900">{opening.name}</h3>
      <p className="text-[14px] text-ink-500 mt-0.5">
        {plural(locale, total, t.catalog.lessons)}
        {opening.isTutorial ? t.catalog.tutorialNote : ""}
      </p>
      <div className={branched ? "mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-6" : "mt-5"}>
        {groups.map((group) => (
          <div key={group.branch ?? "all"}>
            {group.branch && (
              <h4 className="text-[17px] font-semibold text-ink-900 mb-1">
                {t.catalog.against} <span className="moves">{branchToLanguage(group.branch, opening.language)}</span>
              </h4>
            )}
            <ol className="text-[15px] text-ink-700 leading-[1.7]">
              {group.names.map((lesson) => (
                <li key={lesson.id}>
                  {lesson.isMoves ? <span className="moves">{lesson.name}</span> : lesson.name}
                  {lesson.moves && (
                    <span className="moves italic text-ink-500"> {lesson.moves}</span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </article>
  );
}
