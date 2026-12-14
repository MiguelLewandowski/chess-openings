import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import type { Language, OpeningSummary } from "@chess-openings/domain";
import { apiClient, type DueReview } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { courseCover, coursePromise, listText, type CourseCover } from "@/lib/course-cover";
import { getI18n } from "@/i18n/server";
import { format, formatNumber, plural } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { lessonTitleParts } from "@/lib/lesson-title";
import { percent } from "@/lib/profile";
import { cn } from "@/lib/cn";
import { MiniBoard } from "@/components/chess/MiniBoard";
import { MoveText } from "@/components/chess/MoveText";
import DueToday from "@/components/DueToday";
import { buttonClasses } from "@/components/ui";
import { PageBody, PageHeader, PageTitle } from "@/components/layout/Page";
import OpeningCard, { DeleteOpeningButton } from "./OpeningCard";
import UserProfile from "./UserProfile";
import { courseName } from "@/lib/course-name";
import { branchToLanguage } from "@/lib/notation-words";
import { groupByLanguage, splitByLanguage } from "@/lib/course-language";
import { messagesFor } from "@/i18n/messages";
import { CourseLanguageScope } from "@/components/chess/CourseLanguageScope";

export async function generateMetadata(): Promise<Metadata> {
    const { t } = await getI18n();
    return { title: t.openings.meta.title };
}

type T = Messages["openings"];

interface Course {
    opening: OpeningSummary;
    cover: CourseCover | null;
    promise: string | null;
    done: number | null;
    firstLessonId: string | null;
}

const byOrder = <T extends { order: number }>(items: T[]) => [...items].sort((a, b) => a.order - b.order);

// Everything a cover shows comes from the course's own lessons: the first one gives the
// position and the side, all of them give the promise.
async function loadCourse(opening: OpeningSummary, token: string | null, locale: Locale, t: T): Promise<Course> {
    const lessons = byOrder(opening.lessons);
    const first = lessons[0];
    const [detail, completed] = await Promise.all([
        // A paid course with no free sample keeps its first lesson closed: no cover then.
        token && first
            ? apiClient.lessons.open(first.id, token).then((outcome) => (outcome?.status === "ok" ? outcome.lesson : null), () => null)
            : null,
        token ? apiClient.progress.completedLessons(opening.id, token).catch(() => null) : null,
    ]);

    const theory = detail?.exercises.find((e) => e.type === "THEORY" && !e.cardKind) ?? detail?.exercises[0];
    const cover = theory
        ? courseCover({ initialFen: theory.initialFen ?? START_FEN, moves: theory.moves }, first?.branch ?? null)
        : null;
    const promise = coursePromise(
        lessons.map((lesson) => ({
            name: lessonTitleParts(lesson.title, opening.name).name,
            branch: lesson.branch ? branchToLanguage(lesson.branch, opening.language) : null,
        })),
        cover?.player ?? null,
        locale,
        t.cover,
    );

    return { opening, cover, promise, done: completed ? completed.length : null, firstLessonId: first?.id ?? null };
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// The course on top: the one the student is in the middle of, or else the first.
function pickFeatured(courses: Course[]): Course {
    return courses.find((c) => c.done !== null && c.done > 0 && c.done < c.opening.lessons.length) ?? courses[0];
}

export default async function OpeningsCatalogPage() {
    const [session, { t: messages, locale }] = await Promise.all([getSession(), getI18n()]);
    const t = messages.openings;
    const token = session?.apiToken ?? null;
    const openings = await apiClient.openings.findAll(session?.apiToken);
    // The courses in the interface language fill the page; the others go to a shelf of their
    // own at the end, each written in its language, never mixed with these.
    const { own, others } = splitByLanguage(openings, locale);

    const tutorials = own.filter((o) => o.isTutorial);
    const courses = await Promise.all(own.filter((o) => !o.isTutorial).map((o) => loadCourse(o, token, locale, t)));
    const otherGroups = await Promise.all(
        groupByLanguage(others).map(async (group) => ({
            language: group.language,
            courses: await Promise.all(group.items.map((o) => loadCourse(o, token, o.language, messagesFor(o.language).openings))),
        })),
    );

    let dueReviews: DueReview[] = [];
    if (session) dueReviews = await apiClient.progress.dueReviews(session.apiToken);

    const isAdmin = session?.role === "ADMIN";
    const featured = courses.length > 0 ? pickFeatured(courses) : null;
    const rest = courses.filter((c) => c !== featured);

    return (
        <div className="flex-1">
            <PageHeader>
                <PageTitle subtitle={catalogCount(locale, t, openings.filter((o) => !o.isTutorial).length, openings.filter((o) => o.isTutorial).length)}>{t.meta.title}</PageTitle>
                <UserProfile sessionArchetype={session?.styleArchetype || null} />
            </PageHeader>

            <PageBody className="mx-auto w-full max-w-6xl">
                {session && dueReviews.length > 0 && <DueToday reviews={dueReviews} />}

                <p className="mb-2 text-[14px] text-ink-600">
                    {t.catalog.diagnosisPrompt}{" "}
                    <Link href="/diagnostico" className="font-semibold text-accent hover:underline underline-offset-4">
                        {t.catalog.diagnosisLink}
                    </Link>
                </p>
                <p className="mb-6 text-[14px] text-ink-600">
                    {messages.quiz.entry.question}{" "}
                    <Link href="/quiz" className="font-semibold text-accent hover:underline underline-offset-4">
                        {messages.quiz.entry.link}
                    </Link>
                </p>

                {openings.length === 0 ? (
                    <EmptyCatalog isAdmin={isAdmin} t={t} />
                ) : (
                    <>
                        {featured && <FeaturedCourse course={featured} canDelete={isAdmin} locale={locale} t={t} />}

                        {rest.length > 0 && (
                            <section aria-labelledby="mais-cursos" className="mt-14 sm:mt-16">
                                <h2 id="mais-cursos" className="font-display font-semibold text-[26px] sm:text-[30px] text-ink-900">
                                    {featured ? t.catalog.otherOpenings : t.meta.title}
                                </h2>
                                <ul className="mt-6 grid grid-cols-1 min-[480px]:grid-cols-2 @4xl:grid-cols-3 gap-5 sm:gap-6">
                                    {rest.map((course) => (
                                        <li key={course.opening.id}>
                                            <OpeningCard
                                                opening={course.opening}
                                                cover={course.cover}
                                                promise={course.promise}
                                                completedLessons={course.done}
                                                canDelete={isAdmin}
                                            />
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        {tutorials.map((tutorial) => (
                            <TutorialNote key={tutorial.id} tutorial={tutorial} canDelete={isAdmin} locale={locale} t={t} />
                        ))}

                        {otherGroups.length > 0 && (
                            <OtherLanguages title={messages.common.courseLanguage.otherLanguages} groups={otherGroups} canDelete={isAdmin} />
                        )}
                    </>
                )}
            </PageBody>
        </div>
    );
}

// The shelf at the end: courses written in another language than the interface, by language.
// Each card speaks its course's language and says which one it is (badge); only the title of the
// shelf is in the interface language.
function OtherLanguages({ title, groups, canDelete }: { title: string; groups: { language: Language; courses: Course[] }[]; canDelete: boolean }) {
    return (
        <section aria-labelledby="outros-idiomas" className="mt-14 sm:mt-16 border-t border-border-default pt-8">
            <h2 id="outros-idiomas" className="font-display font-semibold text-[26px] sm:text-[30px] text-ink-900">
                {title}
            </h2>
            {groups.map((group) => (
                <CourseLanguageScope key={group.language} language={group.language}>
                    <ul className="mt-6 grid grid-cols-1 min-[480px]:grid-cols-2 @4xl:grid-cols-3 gap-5 sm:gap-6">
                        {group.courses.map((course) => (
                            <li key={course.opening.id}>
                                <OpeningCard
                                    opening={course.opening}
                                    cover={course.cover}
                                    promise={course.promise}
                                    completedLessons={course.done}
                                    canDelete={canDelete}
                                    languageBadge
                                />
                            </li>
                        ))}
                    </ul>
                </CourseLanguageScope>
            ))}
        </section>
    );
}

function catalogCount(locale: Locale, t: T, courses: number, tutorials: number): string {
    const openings = plural(locale, courses, t.catalog.count);
    if (tutorials === 0) return openings;
    return format(t.catalog.countWithTutorials, { openings, tutorials: plural(locale, tutorials, t.catalog.tutorials) });
}

// The course on top, big: the opening's position on the walnut board, its name, what it teaches
// and the one button that starts (or continues) it.
function FeaturedCourse({ course, canDelete, locale, t }: { course: Course; canDelete: boolean; locale: Locale; t: T }) {
    const { opening, cover, promise, done, firstLessonId } = course;
    const total = opening.lessons.length;
    const branches = new Set(opening.lessons.map((l) => l.branch).filter(Boolean)).size;
    const hasPaths = opening.paths.length > 1;
    const chosen = hasPaths ? opening.chosenStyle : null;
    const started = (done ?? 0) > 0;

    const action =
        hasPaths && !chosen
            ? { href: `/openings/${opening.slug}`, label: t.catalog.chooseHowToPlay }
            : started || !firstLessonId
              ? { href: `/openings/${opening.slug}`, label: done === total ? t.catalog.reviewTrack : t.catalog.continue }
              : { href: `/lessons/${firstLessonId}`, label: t.catalog.startFirstLesson };

    return (
        <section
            aria-label={format(t.catalog.featured, { name: courseName(opening.name) })}
            className="relative rounded-[18px] bg-surface-card border border-border-subtle shadow-md overflow-hidden grid grid-cols-1 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
        >
            <div className="bg-(--board-frame) p-5 sm:p-8 flex items-center justify-center">
                {cover ? (
                    <MiniBoard
                        fen={cover.fen}
                        orientation={cover.player}
                        label={format(t.catalog.positionAfter, { name: courseName(opening.name), moves: cover.moves })}
                        className="w-full max-w-[420px] border-0"
                    />
                ) : (
                    <div className="aspect-square w-full max-w-[420px] rounded-[6px] bg-surface-sunken" aria-hidden />
                )}
            </div>

            <div className="p-6 sm:p-10 flex flex-col">
                <h2 lang={opening.language} className="font-display font-semibold text-[40px] sm:text-[54px] leading-[0.98] tracking-[-0.01em] text-ink-900">
                    {courseName(opening.name)}
                </h2>
                {cover && (
                    <p className="moves italic text-[22px] sm:text-[26px] text-ink-600 mt-2">
                        <MoveText text={cover.moves} language={opening.language} />
                    </p>
                )}
                {promise && (
                    <p className="mt-5 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed max-w-[38rem]">
                        <MoveText text={promise} language={opening.language} />
                    </p>
                )}

                <dl className="mt-6 grid grid-cols-3 gap-4 max-w-md border-t border-border-subtle pt-4">
                    <Fact term={t.catalog.factLessons} value={formatNumber(locale, total)} />
                    {branches > 0 && <Fact term={t.catalog.factBranches} value={formatNumber(locale, branches)} />}
                    {cover && <Fact term={t.catalog.factYouPlay} value={t.side[cover.player]} small />}
                    {chosen && <Fact term={t.catalog.factPath} value={t.styles[chosen].label} small />}
                </dl>

                {started && (
                    <div className="mt-5 max-w-md">
                        <div
                            className="h-1.5 w-full rounded-full bg-surface-sunken overflow-hidden"
                            role="progressbar"
                            aria-label={format(t.catalog.progressIn, { name: courseName(opening.name) })}
                            aria-valuenow={percent(done ?? 0, total)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        >
                            <div className={cn("h-full rounded-full", done === total ? "bg-reward" : "bg-success")} style={{ width: `${percent(done ?? 0, total)}%` }} />
                        </div>
                        <p className="mt-1.5 text-[13px] text-ink-500">
                            {format(t.catalog.lessonsDone, { done: formatNumber(locale, done ?? 0), total: formatNumber(locale, total) })}
                        </p>
                    </div>
                )}

                <div className="mt-7 @3xl:mt-auto @3xl:pt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link href={action.href} className={buttonClasses({ size: "lg" })}>
                        {action.label}
                    </Link>
                    <Link href={`/openings/${opening.slug}`} className="text-[14px] font-semibold text-accent hover:underline underline-offset-4">
                        {t.catalog.seeAllLessons}
                    </Link>
                </div>
            </div>

            {canDelete && <DeleteOpeningButton opening={opening} className="absolute top-3 right-3" />}
        </section>
    );
}

function Fact({ term, value, small = false }: { term: string; value: string; small?: boolean }) {
    return (
        <div>
            <dt className="text-[13px] text-ink-500">{term}</dt>
            <dd className={cn("font-display font-semibold text-ink-900 leading-tight", small ? "text-[19px] mt-1" : "text-[30px] oldstyle-nums")}>
                {value}
            </dd>
        </div>
    );
}

// The tutorial is not a course: a quiet line under the catalog, for whoever needs it.
function TutorialNote({ tutorial, canDelete, locale, t }: { tutorial: OpeningSummary; canDelete: boolean; locale: Locale; t: T }) {
    const total = tutorial.lessons.length;
    const [name, subtitle] = tutorial.name.split(/:\s*/, 2);
    const topics = byOrder(tutorial.lessons).map((l) => lessonTitleParts(l.title, tutorial.name).name);
    const listed = listText(locale, topics.length > 4 ? [...topics.slice(0, 3), format(t.cover.more, { count: topics.length - 3 })] : topics);

    return (
        <section className="relative mt-14 border-t border-border-default pt-6 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
            <h2 lang={tutorial.language} className="font-display font-semibold text-[21px] text-ink-900 shrink-0">
                {name}
                {subtitle && <span className="font-normal italic text-ink-600">, {subtitle}</span>}
            </h2>
            <p className="text-[14px] text-ink-600 flex-1">
                {format(t.catalog.tutorialNote, { lessons: plural(locale, total, t.catalog.tutorialLessons), topics: listed.toLowerCase() })}{" "}
                <Link href={`/openings/${tutorial.slug}`} className="font-semibold text-accent hover:underline underline-offset-4">
                    {t.catalog.openTutorial}
                </Link>
            </p>
            {canDelete && <DeleteOpeningButton opening={tutorial} className="absolute top-5 right-0" />}
        </section>
    );
}

function EmptyCatalog({ isAdmin, t }: { isAdmin: boolean; t: T }) {
    return (
        <div className="py-16 sm:py-24 max-w-lg">
            <h2 className="font-display font-semibold text-[28px] text-ink-900">{t.catalog.emptyTitle}</h2>
            {isAdmin ? (
                <>
                    <p className="mt-3 text-ink-600 leading-relaxed text-[15px]">
                        {t.catalog.emptyAdmin}
                    </p>
                    <Link href="/admin/import" className={buttonClasses({ className: "mt-6" })}>
                        <PlusCircle className="w-5 h-5" />
                        {t.catalog.importFirst}
                    </Link>
                </>
            ) : (
                <p className="mt-3 text-ink-600 leading-relaxed text-[15px]">{t.catalog.emptyStudent}</p>
            )}
        </div>
    );
}
