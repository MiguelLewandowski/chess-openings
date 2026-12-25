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
    type Notebook,
    type OpeningCover,
    type OpeningSummary,
} from "@chess-openings/domain";
import { apiClient, type DueReview } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { courseCover, type CourseCover } from "@/lib/course-cover";
import { bookCover, bookNote, clothFor, coverSide, shelfCover } from "@/lib/bookshelf";
import { courseReviews } from "@/lib/course-index";
import { deskReason } from "@/lib/desk-reason";
import { courseName } from "@/lib/course-name";
import { lessonTitleParts } from "@/lib/lesson-title";
import { deskOptions, followsTrail, TRAIL_FOLLOW_PATH, TRAIL_PATH, trailAnswers, trailOptions } from "@/lib/trail";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { buttonClasses } from "@/components/ui";
import { PawnCount } from "@/components/book/PawnCount";
import { LibraryShelf } from "@/components/shelf/LibraryShelf";
import { ShelfBook } from "@/components/shelf/ShelfBook";
import { DeleteOpeningButton } from "./DeleteOpeningButton";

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

// The library: one book on the desk, the one being read or a suggestion, with why it is there and
// one button; under it, the case, one compartment per subject (to begin with, White, Black, endgames).
export default async function OpeningsCatalogPage() {
    const [session, { t: messages, locale }, cookieStore] = await Promise.all([getSession(), getI18n(), cookies()]);
    const t = messages.openings;
    const token = session?.apiToken ?? null;
    const reader = session ? deskOptions(cookieStore, session.userId, locale) : null;
    const [openings, covers, progress, due] = await Promise.all([
        apiClient.openings.findAll(token ?? undefined),
        apiClient.openings.covers().catch(() => [] as OpeningCover[]),
        token ? apiClient.progress.profile(token, reader ?? {}).catch(() => null) : null,
        token ? apiClient.progress.dueReviews(token).catch((): DueReview[] => []) : [],
    ]);

    const coverById = new Map(covers.map((cover) => [cover.openingId, cover]));
    const progressById = new Map((progress?.openings ?? []).map((o) => [o.id, o]));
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
                done: progressById.get(opening.id)?.completedLessons ?? 0,
                total: progressById.get(opening.id)?.totalLessons ?? opening.lessons.length,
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
    // A book of the rules is on the desk for the trail's sake: its button leads to the trail's next
    // step, the same one of the dashboard, which is not always this book's next lesson.
    const onTrail = session && desk?.isTutorial
        ? followsTrail(await apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null), trailAnswers(cookieStore, session.userId))
        : false;
    const notebook = desk && token && !desk.isTutorial ? await notebookOf(desk, continueLesson, token) : null;

    return (
        // overflow-x-clip: an open cover near the screen's edge must not widen the page.
        <main className="bookshop flex-1 overflow-x-clip bg-(--wall)">
            <h1 className="sr-only">{t.meta.title}</h1>
            {books.length === 0 ? (
                <div className={COLUMN}>
                    <EmptyCatalog isAdmin={isAdmin} t={t} />
                </div>
            ) : (
                <>
                    {desk && <Desk book={desk} books={books} onTrail={onTrail} notebook={notebook} continueLesson={continueLesson} due={due} locale={locale} messages={messages} />}
                    <section aria-labelledby="na-estante" className={`${COLUMN} py-6 sm:py-8`}>
                        <h2 id="na-estante" className="font-display text-title font-medium leading-tight text-ink-900">
                            {t.library.shelf}
                        </h2>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-7 sm:gap-x-10">
                            {compartments.map(({ subject, books: shelf }) => (
                                <div key={subject} className="min-w-0">
                                    <h3 className="font-display text-sub italic leading-tight text-ink-700">{t.library.shelves[subject]}</h3>
                                    <LibraryShelf label={t.library.shelves[subject]}>
                                        {shelf.map((book) => (
                                            <LibraryBook key={book.opening.id} book={book} canDelete={isAdmin} locale={locale} messages={messages} />
                                        ))}
                                        {subject === openingsEnd?.subject && <BlankBook locale={locale} t={t} />}
                                    </LibraryShelf>
                                </div>
                            ))}
                        </div>
                    </section>
                </>
            )}
        </main>
    );
}

// The course page's column, so the desk and the shelf stand where the book's page does.
const COLUMN = "mx-auto max-w-[1104px] px-4 sm:px-6 lg:px-8";

type T = Messages["openings"];

// A family's entry goes by the family's slug, so its books are found by the lessons of its paths.
const lessonIdsOf = ({ opening }: Book) => [opening, ...opening.paths].flatMap((path) => path.lessons.map((l) => l.id));

function holdsLesson(book: Book, lesson: ContinueLesson | null): lesson is ContinueLesson {
    return !!lesson && lessonIdsOf(book).includes(lesson.lessonId);
}

function deskHref(book: Book, continueLesson: ContinueLesson | null): string {
    return holdsLesson(book, continueLesson) ? `/lessons/${continueLesson.lessonId}` : `/openings/${book.slug}`;
}

// The student's pawns in the desk's course (in the path being studied, when it has several).
async function notebookOf(book: Book, continueLesson: ContinueLesson | null, token: string): Promise<Notebook | null> {
    const path = book.opening.paths.find((p) => p.lessons.some((l) => l.id === continueLesson?.lessonId));
    const detail = await apiClient.openings.findBySlug(path?.slug ?? book.slug, token).catch(() => null);
    return detail?.notebook ?? null;
}

// The book on the desk and, beside it, what to do: why it is here, its name, how far along it is
// and one button. As on the course's page, the reviews that are due come first. Fixed: pointing
// at the shelf does not change it.
function Desk({
    book,
    books,
    onTrail,
    notebook,
    continueLesson,
    due,
    locale,
    messages,
}: {
    book: Book;
    books: Book[];
    onTrail: boolean;
    notebook: Notebook | null;
    continueLesson: ContinueLesson | null;
    due: DueReview[];
    locale: Locale;
    messages: Messages;
}) {
    const t = messages.openings.library;
    const { opening } = book;
    const reviews = courseReviews(lessonIdsOf(book), due);
    const href = onTrail ? TRAIL_FOLLOW_PATH : (reviews?.href ?? deskHref(book, continueLesson));
    const lesson = holdsLesson(book, continueLesson) ? continueLesson : null;
    const [name, subtitle] = courseName(opening.name).split(/:\s*/, 2);
    // Opened and left mid-lesson counts as being read, though no lesson is complete yet.
    const reading = readingState(book) === "reading" || (lesson?.hasProgress ?? false);
    return (
        <section aria-label={t.desk.label} className="desk">
            <div className={`${COLUMN} grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-4 sm:gap-x-10`}>
                <ul className="desk-book" aria-label={name}>
                    <LibraryBook book={book} canDelete={false} locale={locale} messages={messages} open href={href} />
                </ul>
                <div className="min-w-0 pb-5 sm:self-center sm:pb-8">
                    <p className="text-body text-ink-600">{t.desk.reason[deskReason(book, books, reading)]}</p>
                    <h2 lang={opening.language} className="mt-1 font-display text-title font-medium leading-[1.06] text-ink-900 [overflow-wrap:anywhere] sm:text-display">
                        {name}
                        {subtitle && <span className="block text-body sm:text-sub">{subtitle}</span>}
                    </h2>
                    {reading ? (
                        notebook ? (
                            <PawnCount count={notebook.count} t={messages.pawn.count} locale={locale} className="mt-2 text-sub" />
                        ) : (
                            <p className="mt-2 text-body text-ink-700">
                                {format(t.desk.lessons, { done: formatNumber(locale, book.done), total: formatNumber(locale, book.total) })}
                            </p>
                        )
                    ) : (
                        <p lang={opening.language} className="mt-2 max-w-[34rem] font-display text-body leading-snug text-ink-900 sm:text-sub">
                            {opening.description ?? messages.book.promise}
                        </p>
                    )}
                    <div className="mt-4 flex flex-col items-start gap-x-5 gap-y-2 sm:flex-row sm:items-center">
                        <Link href={href} prefetch={onTrail ? false : undefined} className={buttonClasses({ size: "name" })}>
                            {onTrail
                                ? messages.trail.continue
                                : reviews
                                ? plural(locale, reviews.count, messages.openings.course.review)
                                : lesson
                                  ? (lesson.hasProgress ? messages.today.first.resume : reading ? messages.today.lesson.action : t.desk.start)
                                  : reading
                                    ? messages.openings.catalog.continue
                                    : t.desk.start}
                        </Link>
                        {!onTrail && !reviews && lesson && (
                            <p lang={opening.language} className="min-w-0 text-body text-ink-700 [overflow-wrap:anywhere]">
                                {lessonTitleParts(lesson.lessonTitle, opening.name).name}
                            </p>
                        )}
                        {reviews && lesson && (
                            <Link href={deskHref(book, lesson)} className="py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
                                {format(messages.openings.course.orContinue, { number: formatNumber(locale, lesson.lessonOrder) })}
                            </Link>
                        )}
                        {!reading && book.isTutorial && (
                            <Link href={TRAIL_PATH} className="py-1 text-body text-accent underline underline-offset-4 hover:text-accent-hover">
                                {t.trail}
                            </Link>
                        )}
                    </div>
                </div>
            </div>
            <div aria-hidden className="desk-top" />
        </section>
    );
}

function LibraryBook({
    book,
    canDelete,
    locale,
    messages,
    open = false,
    href,
}: {
    book: Book;
    canDelete: boolean;
    locale: Locale;
    messages: Messages;
    // On the desk: open, and going where its button goes.
    open?: boolean;
    href?: string;
}) {
    const { opening, cover, done, total } = book;
    const t = messages.openings;
    const shelfText = messages.home.shelf;
    const name = courseName(opening.name).split(":")[0];
    const state = readingState(book);
    const side = coverSide(opening, cover, book.startFen, shelfText);
    const lessons = plural(locale, total, shelfText.lessons);
    const numbers = { done: formatNumber(locale, done), total: formatNumber(locale, total) };
    const language = opening.language !== locale && shelfText.inLanguage[opening.language];
    // The compartment already says the side.
    const progress = state === "new" ? lessons : state === "finished" ? t.library.finished : format(t.library.desk.lessons, numbers);

    return (
        <ShelfBook
            href={href ?? `/openings/${opening.slug}`}
            name={name}
            language={opening.language}
            cloth={clothFor(opening)}
            cover={cover}
            boardLabel={cover?.moves ? format(shelfText.position, { name, moves: cover.moves }) : name}
            note={state === "finished" ? progress : bookNote([language, progress])}
            pageAction={open ? undefined : state === "new" ? shelfText.start : state === "reading" ? t.catalog.continue : t.library.review}
            // "Abertura do Bispo, de brancas, 5 de 15 lições feitas".
            ariaLabel={`${name}, ${bookNote([language, side, state === "new" ? lessons : format(t.catalog.lessonsDone, numbers)])}`}
            ribbon={state === "reading"}
            open={open}
        >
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
            boardLabel=""
            note={b.title}
            pageAction={b.go}
            ariaLabel={b.label}
            coverContent={
                <span className="m-auto grid aspect-square w-full place-items-center border-2 border-dashed border-[#B99A5E] font-display text-display italic text-[#6E5A40]">?</span>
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
