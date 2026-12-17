import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import type { OpeningCover, OpeningSummary, UserProfile as Progress } from "@chess-openings/domain";
import { apiClient, type DueReview } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { courseCover, COURSE_LANGUAGE_BADGE, type CourseCover } from "@/lib/course-cover";
import { bookCover, clothFor, shelfCover } from "@/lib/bookshelf";
import { arrangeLibrary, readingState, type LibraryBook, type LibraryShelf as Shelf } from "@/lib/library";
import { courseName } from "@/lib/course-name";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import DueToday from "@/components/DueToday";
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

interface Book extends LibraryBook {
    opening: OpeningSummary;
    cover: CourseCover | null;
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// The cover comes from the public covers (one request for the whole catalog). A paid course
// without a free sample has none there; for a student who has it, its first lesson gives it.
async function coverOf(opening: OpeningSummary, covers: Map<string, OpeningCover>, token: string | null): Promise<CourseCover | null> {
    const known = shelfCover(covers.get(opening.id));
    if (known || opening.isTutorial || !token) return bookCover(opening, known);
    const first = [...opening.lessons].sort((a, b) => a.order - b.order)[0];
    if (!first) return null;
    const outcome = await apiClient.lessons.open(first.id, token).catch(() => null);
    if (outcome?.status !== "ok") return null;
    const theory = outcome.lesson.exercises.find((e) => e.type === "THEORY" && !e.cardKind) ?? outcome.lesson.exercises[0];
    return theory ? courseCover({ initialFen: theory.initialFen ?? START_FEN, moves: theory.moves }, first.branch ?? null) : null;
}

export default async function OpeningsCatalogPage() {
    const [session, { t: messages, locale }] = await Promise.all([getSession(), getI18n()]);
    const t = messages.openings;
    const token = session?.apiToken ?? null;
    // Three requests for the whole library: the catalog, the covers and the student's progress.
    const [openings, covers, progress, dueReviews] = await Promise.all([
        apiClient.openings.findAll(token ?? undefined),
        apiClient.openings.covers().catch(() => [] as OpeningCover[]),
        token ? apiClient.progress.profile(token).catch(() => null) : null,
        token ? apiClient.progress.dueReviews(token).catch(() => [] as DueReview[]) : ([] as DueReview[]),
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
                side: opening.isTutorial ? null : (cover?.player ?? null),
                done: doneById.get(opening.id) ?? 0,
                total: opening.lessons.length,
            };
        }),
    );
    const shelves = arrangeLibrary(books, locale, continueSlug(progress));
    const isAdmin = session?.role === "ADMIN";
    // The blank book closes the last shelf of courses in the reader's language.
    const blankShelf = [...shelves].reverse().find((s) => s.kind === "white" || s.kind === "black" || s.kind === "more");
    const tutorials = openings.filter((o) => o.isTutorial).length;

    return (
        // overflow-x-clip: an open cover near the screen's edge must not widen the page.
        <div className="bookshop flex-1 overflow-x-clip bg-(--wall)">
            <PageHeader>
                <PageTitle subtitle={catalogCount(locale, t, openings.length - tutorials, tutorials)}>{t.meta.title}</PageTitle>
                <UserProfile sessionArchetype={session?.styleArchetype || null} />
            </PageHeader>

            <PageBody>
                {dueReviews.length > 0 && <DueToday reviews={dueReviews} />}

                <p className="text-caption text-ink-600">
                    {t.catalog.diagnosisPrompt}{" "}
                    <Link href="/diagnostico" className="font-semibold text-accent hover:underline underline-offset-4">
                        {t.catalog.diagnosisLink}
                    </Link>
                </p>
                <p className="mt-1 text-caption text-ink-600">
                    {messages.quiz.entry.question}{" "}
                    <Link href="/quiz" className="font-semibold text-accent hover:underline underline-offset-4">
                        {messages.quiz.entry.link}
                    </Link>
                </p>

                {shelves.length === 0 ? (
                    <EmptyCatalog isAdmin={isAdmin} t={t} />
                ) : (
                    <div className="mt-8 sm:mt-10 flex flex-col gap-12 sm:gap-14">
                        {shelves.map((shelf) => (
                            <LibraryShelf
                                key={`${shelf.kind}-${shelf.language}`}
                                id={`prateleira-${shelf.kind}-${shelf.language}`}
                                heading={<ShelfHeading shelf={shelf} locale={locale} t={t} />}
                                label={shelfTitle(shelf, t)}
                                previous={t.library.previous}
                                next={t.library.next}
                            >
                                {shelf.books.map((book) => (
                                    <LibraryBookItem key={book.opening.id} book={book} canDelete={isAdmin} locale={locale} messages={messages} />
                                ))}
                                {shelf === blankShelf && <BlankBook locale={locale} t={t} />}
                            </LibraryShelf>
                        ))}
                    </div>
                )}
            </PageBody>
        </div>
    );
}

// The course the student studied last (only meaningful once they started one).
function continueSlug(progress: Progress | null): string | null {
    return progress?.continueLesson?.hasProgress ? progress.continueLesson.openingSlug : null;
}

type T = Messages["openings"];

function shelfTitle(shelf: Shelf<Book>, t: T): string {
    if (shelf.kind === "language") return format(t.library.shelves.language, { language: t.library.languageNames[shelf.language] });
    return t.library.shelves[shelf.kind];
}

function ShelfHeading({ shelf, locale, t }: { shelf: Shelf<Book>; locale: Locale; t: T }) {
    return (
        <>
            <h2 className="font-display font-semibold text-[24px] sm:text-[28px] leading-tight text-ink-900">
                {shelfTitle(shelf, t)}
                <span className="ml-2 align-baseline font-body text-caption font-medium text-ink-500">{plural(locale, shelf.books.length, t.library.books)}</span>
            </h2>
            <p className="mt-0.5 text-caption text-ink-600">{t.library.notes[shelf.kind]}</p>
        </>
    );
}

function LibraryBookItem({ book, canDelete, locale, messages }: { book: Book; canDelete: boolean; locale: Locale; messages: Messages }) {
    const { opening, cover, done, total } = book;
    const t = messages.openings;
    const shelfText = messages.home.shelf;
    const [name, subtitle] = courseName(opening.name).split(/:\s*/, 2);
    const state = readingState(book);
    const lessons = plural(locale, total, shelfText.lessons);
    const counted = format(t.catalog.lessonsDone, { done: formatNumber(locale, done), total: formatNumber(locale, total) });
    const side = opening.isTutorial ? shelfText.tutorial : cover ? (cover.player === "white" ? shelfText.white : shelfText.black) : null;
    const badge = opening.language !== locale ? COURSE_LANGUAGE_BADGE[opening.language] : null;

    return (
        <ShelfBook
            href={`/openings/${opening.slug}`}
            name={name}
            subtitle={subtitle}
            language={opening.language}
            cloth={clothFor(opening.slug, opening.isTutorial)}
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
        >
            {canDelete && <DeleteOpeningButton opening={opening} className="absolute -top-3 -right-2 z-[6]" />}
        </ShelfBook>
    );
}

// The blank book at the end of the shelves: the catalog does not have every opening yet. The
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

function catalogCount(locale: Locale, t: T, courses: number, tutorials: number): string {
    const openings = plural(locale, courses, t.catalog.count);
    if (tutorials === 0) return openings;
    return format(t.catalog.countWithTutorials, { openings, tutorials: plural(locale, tutorials, t.catalog.tutorials) });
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
