import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { PlusCircle } from "lucide-react";
import {
    bySubject,
    deskBook,
    readingState,
    type ContinueLesson,
    type LibraryCourse,
    type OpeningCover,
    type OpeningSummary,
    type TrailProgress,
} from "@chess-openings/domain";
import { apiClient, type DueReview } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { courseCover, COURSE_LANGUAGE_BADGE, type CourseCover } from "@/lib/course-cover";
import { bookCover, clothFor, coverSide, shelfCover } from "@/lib/bookshelf";
import { courseReviews } from "@/lib/course-index";
import { courseName } from "@/lib/course-name";
import { deskOptions, TRAIL_PATH } from "@/lib/trail";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { buttonClasses } from "@/components/ui";
import { PageBody, PageHeader, PageTitle } from "@/components/layout/Page";
import { LibraryShelf } from "@/components/shelf/LibraryShelf";
import { ShelfBook } from "@/components/shelf/ShelfBook";
import { DeleteOpeningButton } from "./DeleteOpeningButton";
import UserProfile from "./UserProfile";

export async function generateMetadata(): Promise<Metadata> {
    const { t } = await getI18n();
    return { title: t.openings.meta.title };
}

interface Book extends LibraryCourse {
    opening: OpeningSummary;
    cover: CourseCover | null;
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// The cover comes from the public covers (one request for the whole catalog). A paid course
// without a free sample has none there; for a student who has it, its first lesson gives it.
async function coverOf(opening: OpeningSummary, covers: Map<string, OpeningCover>, token: string | null): Promise<CourseCover | null> {
    const known = shelfCover(covers.get(opening.id), opening.language);
    if (known || opening.isTutorial || !token) return bookCover(opening, known);
    const first = [...opening.lessons].sort((a, b) => a.order - b.order)[0];
    if (!first) return null;
    const outcome = await apiClient.lessons.open(first.id, token).catch(() => null);
    if (outcome?.status !== "ok") return null;
    const theory = outcome.lesson.exercises.find((e) => e.type === "THEORY" && !e.cardKind) ?? outcome.lesson.exercises[0];
    return theory ? courseCover({ initialFen: theory.initialFen ?? START_FEN, moves: theory.moves }, opening.language, { branch: first.branch ?? null }) : null;
}

// The library: the book being read open on the desk, with the next lesson and its button; under
// it, the case, one compartment per subject (to begin with, White, Black, endgames).
export default async function OpeningsCatalogPage() {
    const [session, { t: messages, locale }, cookieStore] = await Promise.all([getSession(), getI18n(), cookies()]);
    const t = messages.openings;
    const token = session?.apiToken ?? null;
    const reader = session ? deskOptions(cookieStore, session.userId, locale) : null;
    const [openings, covers, progress, trail, due] = await Promise.all([
        apiClient.openings.findAll(token ?? undefined),
        apiClient.openings.covers().catch(() => [] as OpeningCover[]),
        token ? apiClient.progress.profile(token, reader ?? {}).catch(() => null) : null,
        token ? apiClient.trail.progress(token).catch(() => null) : null,
        token ? apiClient.progress.dueReviews(token).catch((): DueReview[] => []) : [],
    ]);

    const coverById = new Map(covers.map((cover) => [cover.openingId, cover]));
    const doneById = new Map((progress?.openings ?? []).map((o) => [o.id, o.completedLessons]));
    const books: Book[] = await Promise.all(
        openings.map(async (opening) => {
            const cover = await coverOf(opening, coverById, token);
            return {
                opening,
                cover,
                slug: opening.slug,
                language: opening.language,
                isTutorial: opening.isTutorial,
                startFen: coverById.get(opening.id)?.initialFen ?? null,
                side: opening.isTutorial ? null : (cover?.player ?? null),
                done: doneById.get(opening.id) ?? 0,
                total: opening.lessons.length,
            };
        }),
    );
    // The API picks the book of the desk along with its next lesson (the dashboard shows the same
    // one); without the student's progress, the same rule offers a first book here.
    const continueLesson = progress?.continueLesson ?? null;
    const desk = continueLesson
        ? (books.find((b) => holdsLesson(b, continueLesson)) ?? null)
        : progress
          ? null
          : deskBook(books, { continueSlug: null, knowsMoves: reader?.skipRules ?? false, locale });
    // The reader's language first in each compartment; a course in another language carries its badge.
    const compartments = bySubject(books.filter((b) => b !== desk)).map((group) => ({
        ...group,
        books: [...group.books].sort((a, b) => Number(a.opening.language !== locale) - Number(b.opening.language !== locale)),
    }));
    const isAdmin = session?.role === "ADMIN";
    // "Peça um livro" closes the openings: after the last compartment of openings, else the last one.
    const openingsEnd = [...compartments].reverse().find((c) => c.subject === "white" || c.subject === "black" || c.subject === "other") ?? compartments.at(-1);
    // The desk already points a beginner to the trail; the shelf's link would repeat it.
    const trailOnDesk = !!desk && desk.isTutorial && readingState(desk) !== "reading";

    return (
        // overflow-x-clip: an open cover near the screen's edge must not widen the page.
        <div className="bookshop flex-1 overflow-x-clip bg-(--wall)">
            <PageHeader>
                <PageTitle>{t.meta.title}</PageTitle>
                <UserProfile sessionArchetype={session?.styleArchetype || null} />
            </PageHeader>

            {books.length === 0 ? (
                <PageBody>
                    <EmptyCatalog isAdmin={isAdmin} t={t} />
                </PageBody>
            ) : (
                <>
                    {desk && <Desk book={desk} continueLesson={continueLesson} due={due} locale={locale} messages={messages} />}
                    <PageBody>
                        <section aria-labelledby="na-estante">
                            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-x-4 gap-y-1">
                                <h2 id="na-estante" className="font-display font-semibold text-[24px] sm:text-[28px] leading-tight text-ink-900">
                                    {t.library.shelf}
                                </h2>
                                {!trailOnDesk && <TrailLink trail={trail} t={t} />}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-x-4 sm:gap-x-10 gap-y-4">
                                {compartments.map(({ subject, books: shelf }) => (
                                    <div key={subject} className="min-w-0">
                                        <h3 className="font-display italic text-[20px] leading-tight text-ink-700">{t.library.shelves[subject]}</h3>
                                        <LibraryShelf label={t.library.shelves[subject]}>
                                            {shelf.map((book) => (
                                                <LibraryBookItem key={book.opening.id} book={book} canDelete={isAdmin} locale={locale} messages={messages} />
                                            ))}
                                            {subject === openingsEnd?.subject && <BlankBook locale={locale} t={t} />}
                                        </LibraryShelf>
                                    </div>
                                ))}
                            </div>
                        </section>
                    </PageBody>
                </>
            )}
        </div>
    );
}

type T = Messages["openings"];

// A family's entry goes by the family's slug, so its books are found by the lessons of its paths.
const lessonIdsOf = ({ opening }: Book) => [opening, ...opening.paths].flatMap((path) => path.lessons.map((l) => l.id));

function holdsLesson(book: Book, lesson: ContinueLesson | null): lesson is ContinueLesson {
    return !!lesson && lessonIdsOf(book).includes(lesson.lessonId);
}

function deskHref(book: Book, continueLesson: ContinueLesson | null): string {
    return holdsLesson(book, continueLesson) ? `/lessons/${continueLesson.lessonId}` : `/openings/${book.slug}`;
}

// The book on the desk, open at its title page, and beside it what to do: its name, how far
// along, the next lesson and one button. As on the course's page, the reviews that are due come
// first; the next lesson is then the link above the button.
function Desk({
    book,
    continueLesson,
    due,
    locale,
    messages,
}: {
    book: Book;
    continueLesson: ContinueLesson | null;
    due: DueReview[];
    locale: Locale;
    messages: Messages;
}) {
    const t = messages.openings.library;
    const reviews = courseReviews(lessonIdsOf(book), due);
    const href = reviews?.href ?? deskHref(book, continueLesson);
    const [name, subtitle] = courseName(book.opening.name).split(/:\s*/, 2);
    // Opened and left mid-lesson counts as being read, though no lesson is complete yet.
    const reading = readingState(book) === "reading" || (holdsLesson(book, continueLesson) && continueLesson.hasProgress);
    const lesson = holdsLesson(book, continueLesson) ? continueLesson.lessonTitle : null;
    return (
        <section aria-label={t.desk.label} className="desk">
            <div className="desk-inner grid items-end gap-x-10 gap-y-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                <ul className="desk-book order-2 sm:order-1" aria-label={name}>
                    <LibraryBookItem book={book} canDelete={false} locale={locale} messages={messages} open foot={false} href={href} />
                </ul>
                <div className="order-1 sm:order-2 sm:pb-8 max-w-[520px] min-w-0">
                    <h2 lang={book.opening.language} className="font-display font-semibold leading-tight text-balance text-ink-900 text-[28px] sm:text-[36px]">
                        {name}
                    </h2>
                    {!reading && (
                        <p className="mt-1 text-body text-ink-700">
                            {[subtitle, plural(locale, book.total, messages.home.shelf.lessons)].filter(Boolean).join(" · ")}
                        </p>
                    )}
                    {reading && (
                        <div className="mt-2 flex items-center gap-3">
                            <ThinBar done={book.done} total={book.total} className="w-40" />
                            <span className="text-caption text-ink-700 tabular-nums">
                                {format(t.desk.lessons, { done: formatNumber(locale, book.done), total: formatNumber(locale, book.total) })}
                            </span>
                        </div>
                    )}
                    {lesson && (
                        <p className="mt-2 text-body text-ink-700">
                            {reviews ? (
                                <Link href={deskHref(book, continueLesson)} className="text-accent font-semibold no-underline hover:underline focus-visible:underline">
                                    {format(t.desk.next, { lesson })}
                                </Link>
                            ) : (
                                format(t.desk.next, { lesson })
                            )}
                        </p>
                    )}
                    {!reading && book.isTutorial && (
                        <p className="mt-2 text-body">
                            <Link href={TRAIL_PATH} className="text-accent font-semibold no-underline hover:underline focus-visible:underline">
                                {t.trail} <span aria-hidden>&rarr;</span>
                            </Link>
                        </p>
                    )}
                    <Link href={href} className={buttonClasses({ size: "md", className: "mt-4" })}>
                        {reviews ? plural(locale, reviews.count, messages.openings.course.review) : reading ? messages.openings.catalog.continue : t.desk.start}
                    </Link>
                </div>
            </div>
            <div aria-hidden className="desk-top" />
        </section>
    );
}

function TrailLink({ trail, t }: { trail: TrailProgress | null; t: T }) {
    const text = trail?.started ? format(t.library.trailSteps, { done: trail.doneSteps, total: trail.totalSteps }) : t.library.trail;
    return (
        <Link href={TRAIL_PATH} className="text-caption font-semibold text-accent no-underline hover:underline focus-visible:underline">
            {text} <span aria-hidden>&rarr;</span>
        </Link>
    );
}

function ThinBar({ done, total, className }: { done: number; total: number; className?: string }) {
    return (
        <span aria-hidden className={`thin-bar ${className ?? ""}`}>
            <span style={{ width: `${Math.round((100 * done) / Math.max(total, 1))}%` }} />
        </span>
    );
}

function LibraryBookItem({
    book,
    canDelete,
    locale,
    messages,
    open = false,
    foot = true,
    href,
}: {
    book: Book;
    canDelete: boolean;
    locale: Locale;
    messages: Messages;
    open?: boolean;
    foot?: boolean;
    // The desk's book opens where its button goes: the next lesson.
    href?: string;
}) {
    const { opening, cover, done, total } = book;
    const t = messages.openings;
    const shelfText = messages.home.shelf;
    const [name, subtitle] = courseName(opening.name).split(/:\s*/, 2);
    const state = readingState(book);
    const lessons = plural(locale, total, shelfText.lessons);
    const counted = format(t.catalog.lessonsDone, { done: formatNumber(locale, done), total: formatNumber(locale, total) });
    const side = coverSide(opening, cover, book.startFen, shelfText);
    const badge = opening.language !== locale ? COURSE_LANGUAGE_BADGE[opening.language] : null;

    return (
        <ShelfBook
            href={href ?? `/openings/${opening.slug}`}
            name={name}
            subtitle={subtitle}
            language={opening.language}
            cloth={clothFor(opening)}
            cover={cover}
            side={side}
            badge={badge}
            boardLabel={cover?.moves ? format(shelfText.position, { name, moves: cover.moves }) : name}
            footer={state === "new" ? lessons : format(t.library.progress, { done: formatNumber(locale, done), total: formatNumber(locale, total) })}
            pageNote={state === "new" ? lessons : counted}
            pageAction={state === "new" ? shelfText.start : state === "reading" ? t.catalog.continue : t.library.review}
            // "Abertura do Bispo, de brancas, 5 de 15 lições feitas".
            ariaLabel={[name, side?.toLowerCase(), state === "new" ? lessons : counted, badge].filter(Boolean).join(", ")}
            ribbon={state === "reading"}
            open={open}
        >
            {foot && state !== "new" && (
                <span aria-hidden className="book-foot">
                    <ThinBar done={done} total={total} />
                    <span className="mt-1 block text-caption tabular-nums text-ink-600">
                        {state === "finished" ? t.library.finished : format(t.library.progress, { done: formatNumber(locale, done), total: formatNumber(locale, total) })}
                    </span>
                </span>
            )}
            {canDelete && <DeleteOpeningButton opening={opening} className="absolute -top-3 -right-2 z-[6]" />}
        </ShelfBook>
    );
}

// The blank book at the end of the case: the catalog does not have every opening yet. The
// diagnosis finds the openings that cost the student points and asks for the missing course
// ("Quero este curso"), so the request lands where it can say which one.
function BlankBook({ locale, t }: { locale: Locale; t: T }) {
    const b = t.library.blank;
    return (
        <ShelfBook
            href="/diagnostico"
            className="book-blank"
            name={b.action}
            language={locale}
            cloth="walnut"
            cover={null}
            side={null}
            badge={null}
            boardLabel=""
            footer=""
            pageNote={b.page}
            pageAction={b.go}
            ariaLabel={b.label}
            coverContent={
                <span className="flex h-full flex-col justify-center text-center px-1">
                    <span className="font-display italic text-caption sm:text-[20px] leading-snug text-[#6E5A40]">{b.title}</span>
                    <span className="mt-3 sm:mt-4 mx-auto h-px w-1/3 bg-[#B99A5E]" aria-hidden />
                    <h3 className="mt-3 sm:mt-4 font-display font-medium text-[19px] sm:text-[26px] leading-[1.05]">{b.action}</h3>
                </span>
            }
        />
    );
}

function EmptyCatalog({ isAdmin, t }: { isAdmin: boolean; t: T }) {
    return (
        <div className="py-16 sm:py-24 max-w-lg">
            <h2 className="font-display font-semibold text-[28px] text-ink-900">{t.catalog.emptyTitle}</h2>
            {isAdmin ? (
                <>
                    <p className="mt-3 text-ink-600 leading-relaxed text-body">{t.catalog.emptyAdmin}</p>
                    <Link href="/admin/import" className={buttonClasses({ className: "mt-6" })}>
                        <PlusCircle className="w-5 h-5" />
                        {t.catalog.importFirst}
                    </Link>
                </>
            ) : (
                <p className="mt-3 text-ink-600 leading-relaxed text-body">{t.catalog.emptyStudent}</p>
            )}
        </div>
    );
}
