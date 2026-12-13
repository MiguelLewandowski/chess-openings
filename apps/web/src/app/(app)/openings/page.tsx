import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import { OPENING_STYLE_LABELS, type OpeningSummary } from "@chess-openings/domain";
import { apiClient, type DueReview } from "@/lib/api-client";
import { getSession } from "@/lib/session";
import { courseCover, coursePromise, sideLabel, type CourseCover } from "@/lib/course-cover";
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

export const metadata: Metadata = { title: "Aberturas" };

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
async function loadCourse(opening: OpeningSummary, token: string | null): Promise<Course> {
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
        lessons.map((lesson) => ({ name: lessonTitleParts(lesson.title, opening.name).name, branch: lesson.branch })),
        cover?.player ?? null,
    );

    return { opening, cover, promise, done: completed ? completed.length : null, firstLessonId: first?.id ?? null };
}

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

// The course on top: the one the student is in the middle of, or else the first.
function pickFeatured(courses: Course[]): Course {
    return courses.find((c) => c.done !== null && c.done > 0 && c.done < c.opening.lessons.length) ?? courses[0];
}

export default async function OpeningsCatalogPage() {
    const session = await getSession();
    const token = session?.apiToken ?? null;
    const openings = await apiClient.openings.findAll(session?.apiToken);

    const tutorials = openings.filter((o) => o.isTutorial);
    const courses = await Promise.all(openings.filter((o) => !o.isTutorial).map((o) => loadCourse(o, token)));

    let dueReviews: DueReview[] = [];
    if (session) dueReviews = await apiClient.progress.dueReviews(session.apiToken);

    const isAdmin = session?.role === "ADMIN";
    const featured = courses.length > 0 ? pickFeatured(courses) : null;
    const rest = courses.filter((c) => c !== featured);

    return (
        <div className="flex-1">
            <PageHeader>
                <PageTitle subtitle={catalogCount(courses.length, tutorials.length)}>Aberturas</PageTitle>
                <UserProfile sessionArchetype={session?.styleArchetype || null} />
            </PageHeader>

            <PageBody className="mx-auto w-full max-w-6xl">
                {session && dueReviews.length > 0 && <DueToday reviews={dueReviews} />}

                <p className="mb-6 text-[14px] text-ink-600">
                    Quer saber por onde começar?{" "}
                    <Link href="/diagnostico" className="font-semibold text-accent hover:underline underline-offset-4">
                        Veja em quais aberturas você perde pontos no Lichess ou no Chess.com
                    </Link>
                </p>

                {openings.length === 0 ? (
                    <EmptyCatalog isAdmin={isAdmin} />
                ) : (
                    <>
                        {featured && <FeaturedCourse course={featured} canDelete={isAdmin} />}

                        {rest.length > 0 && (
                            <section aria-labelledby="mais-cursos" className="mt-14 sm:mt-16">
                                <h2 id="mais-cursos" className="font-display font-semibold text-[26px] sm:text-[30px] text-ink-900">
                                    {featured ? "Outras aberturas" : "Aberturas"}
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
                            <TutorialNote key={tutorial.id} tutorial={tutorial} canDelete={isAdmin} />
                        ))}
                    </>
                )}
            </PageBody>
        </div>
    );
}

function catalogCount(courses: number, tutorials: number): string {
    const parts = [`${courses} ${courses === 1 ? "abertura" : "aberturas"}`];
    if (tutorials > 0) parts.push(tutorials === 1 ? "um tutorial" : `${tutorials} tutoriais`);
    return parts.join(" e ");
}

// The course on top, big: the opening's position on the walnut board, its name, what it teaches
// and the one button that starts (or continues) it.
function FeaturedCourse({ course, canDelete }: { course: Course; canDelete: boolean }) {
    const { opening, cover, promise, done, firstLessonId } = course;
    const total = opening.lessons.length;
    const branches = new Set(opening.lessons.map((l) => l.branch).filter(Boolean)).size;
    const hasPaths = opening.paths.length > 1;
    const chosen = hasPaths ? opening.chosenStyle : null;
    const started = (done ?? 0) > 0;

    const action =
        hasPaths && !chosen
            ? { href: `/openings/${opening.slug}`, label: "Escolher como jogar" }
            : started || !firstLessonId
              ? { href: `/openings/${opening.slug}`, label: done === total ? "Revisar a trilha" : "Continuar" }
              : { href: `/lessons/${firstLessonId}`, label: "Começar a primeira lição" };

    return (
        <section
            aria-label={`Em destaque: ${courseName(opening.name)}`}
            className="relative rounded-[18px] bg-surface-card border border-border-subtle shadow-md overflow-hidden grid grid-cols-1 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
        >
            <div className="bg-(--board-frame) p-5 sm:p-8 flex items-center justify-center">
                {cover ? (
                    <MiniBoard
                        fen={cover.fen}
                        orientation={cover.player}
                        label={`${courseName(opening.name)}: posição depois de ${cover.moves}`}
                        className="w-full max-w-[420px] border-0"
                    />
                ) : (
                    <div className="aspect-square w-full max-w-[420px] rounded-[6px] bg-surface-sunken" aria-hidden />
                )}
            </div>

            <div className="p-6 sm:p-10 flex flex-col">
                <h2 className="font-display font-semibold text-[40px] sm:text-[54px] leading-[0.98] tracking-[-0.01em] text-ink-900">
                    {courseName(opening.name)}
                </h2>
                {cover && (
                    <p className="moves italic text-[22px] sm:text-[26px] text-ink-600 mt-2">
                        <MoveText text={cover.moves} />
                    </p>
                )}
                {promise && (
                    <p className="mt-5 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed max-w-[38rem]">
                        <MoveText text={promise} />
                    </p>
                )}

                <dl className="mt-6 grid grid-cols-3 gap-4 max-w-md border-t border-border-subtle pt-4">
                    <Fact term="Lições" value={String(total)} />
                    {branches > 0 && <Fact term="Ramos" value={String(branches)} />}
                    {cover && <Fact term="Você joga" value={sideLabel(cover.player)} small />}
                    {chosen && <Fact term="Caminho" value={OPENING_STYLE_LABELS[chosen]} small />}
                </dl>

                {started && (
                    <div className="mt-5 max-w-md">
                        <div
                            className="h-1.5 w-full rounded-full bg-surface-sunken overflow-hidden"
                            role="progressbar"
                            aria-label={`Progresso em ${courseName(opening.name)}`}
                            aria-valuenow={percent(done ?? 0, total)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                        >
                            <div className={cn("h-full rounded-full", done === total ? "bg-reward" : "bg-success")} style={{ width: `${percent(done ?? 0, total)}%` }} />
                        </div>
                        <p className="mt-1.5 text-[13px] text-ink-500">
                            {done} de {total} lições feitas
                        </p>
                    </div>
                )}

                <div className="mt-7 @3xl:mt-auto @3xl:pt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Link href={action.href} className={buttonClasses({ size: "lg" })}>
                        {action.label}
                    </Link>
                    <Link href={`/openings/${opening.slug}`} className="text-[14px] font-semibold text-accent hover:underline underline-offset-4">
                        Ver todas as lições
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
function TutorialNote({ tutorial, canDelete }: { tutorial: OpeningSummary; canDelete: boolean }) {
    const total = tutorial.lessons.length;
    const [name, subtitle] = tutorial.name.split(/:\s*/, 2);
    const topics = byOrder(tutorial.lessons).map((l) => lessonTitleParts(l.title, tutorial.name).name);
    const listed = topics.length > 4 ? `${topics.slice(0, 3).join(", ")} e mais ${topics.length - 3}` : topics.join(", ");

    return (
        <section className="relative mt-14 border-t border-border-default pt-6 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
            <h2 className="font-display font-semibold text-[21px] text-ink-900 shrink-0">
                {name}
                {subtitle && <span className="font-normal italic text-ink-600">, {subtitle}</span>}
            </h2>
            <p className="text-[14px] text-ink-600 flex-1">
                {total} {total === 1 ? "lição curta" : "lições curtas"} para quem ainda está aprendendo: {listed.toLowerCase()}.{" "}
                <Link href={`/openings/${tutorial.slug}`} className="font-semibold text-accent hover:underline underline-offset-4">
                    Abrir o tutorial
                </Link>
            </p>
            {canDelete && <DeleteOpeningButton opening={tutorial} className="absolute top-5 right-0" />}
        </section>
    );
}

function EmptyCatalog({ isAdmin }: { isAdmin: boolean }) {
    return (
        <div className="py-16 sm:py-24 max-w-lg">
            <h2 className="font-display font-semibold text-[28px] text-ink-900">Ainda não há aberturas publicadas</h2>
            {isAdmin ? (
                <>
                    <p className="mt-3 text-ink-600 leading-relaxed text-[15px]">
                        Importe um estudo público da Lichess: cada capítulo vira uma lição, com a linha comentada e a prática de
                        memória.
                    </p>
                    <Link href="/admin/import" className={buttonClasses({ className: "mt-6" })}>
                        <PlusCircle className="w-5 h-5" />
                        Importar o primeiro estudo
                    </Link>
                </>
            ) : (
                <p className="mt-3 text-ink-600 leading-relaxed text-[15px]">Quando a primeira abertura for publicada, ela aparece aqui.</p>
            )}
        </div>
    );
}
