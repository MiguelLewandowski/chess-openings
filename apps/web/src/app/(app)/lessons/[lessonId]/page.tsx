import type { Metadata } from "next"
import { cache } from "react"
import Board from "@/components/chess/Board"
import BoardFrame from "@/components/chess/BoardFrame"
import LessonSession from "@/components/chess/LessonSession"
import { LessonStartBeacon } from "@/components/metrics/LessonStartBeacon"
import DiagramCaption from "@/components/chess/DiagramCaption"
import { NotebookSheet } from "@/components/notebook"
import { MoveText } from "@/components/chess/MoveText"
import { apiClient } from "@/lib/api-client"
import { getSession } from "@/lib/session"
import { ChessWrapper } from "@/lib/chess"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { PageBody, PageHeader } from "@/components/layout/Page"
import { LessonCards } from "@/components/chess/LessonCards"
import { CourseScreenFrame } from "@/components/chess/CourseScreenFrame"
import { courseScreen } from "@/lib/course-language"
import { lessonShortTitle } from "@/lib/profile"
import { nextLessonInBranch } from "@/lib/lesson-track"
import { lessonTitleParts } from "@/lib/lesson-title"
import { isGuestEmail } from "@chess-openings/domain"
import { UnlockCourse } from "@/components/UnlockCourse"
import type { LockedCourse } from "@/lib/course-access"
import { getI18n } from "@/i18n/server"
import type { Messages } from "@/i18n/messages"
import { format } from "@/i18n/format"
import { loginPathFor } from "@/lib/safe-next-path"
import { courseName } from "@/lib/course-name"
import { cookies } from "next/headers"
import type { DueReview } from "@/lib/api-client"
import { reviewHref } from "@/lib/today-plan"
import { REVIEWED_TODAY_COOKIE, parseReviewedToday, reviewQueueAfter } from "@/lib/review-session"
import { plural } from "@/i18n/format"
import { isGuidedVisit } from "@/lib/first-visit"
import { GuestSaveInvite } from "@/components/GuestSaveInvite"
import { tutorialEnd } from "@/lib/tutorial-end"

// The tab title and the page need the same lesson: cache() makes it one request.
const findLesson = cache((id: string, token: string) => apiClient.lessons.open(id, token))

// The last lesson of a tutorial leads on: to the next tutorial, or, after the last one, to the
// catalog to pick an opening. Without the catalog (API down), the catalog page is still right.
async function afterTutorial(slug: string, token: string, t: Messages): Promise<{ url: string; label: string }> {
    const catalog = await apiClient.openings.findAll(token).catch(() => [])
    const end = tutorialEnd(catalog, slug)
    return end.kind === 'tutorial' ? { url: end.url, label: format(t.lesson.nextCourse, { name: end.name }) } : { url: end.url, label: t.lesson.chooseOpening }
}

export async function generateMetadata({ params }: { params: Promise<{ lessonId: string }> }): Promise<Metadata> {
    const session = await getSession()
    if (!session) return {}
    const outcome = await findLesson((await params).lessonId, session.apiToken)
    if (outcome?.status === 'locked') return { title: courseName(outcome.course.name) }
    if (outcome) return { title: lessonShortTitle(outcome.lesson.title, outcome.lesson.opening.name) }
    const { t } = await getI18n()
    return { title: t.lesson.title }
}

export default async function LessonPage({
    params,
    searchParams,
}: {
    params: Promise<{ lessonId: string }>
    // `exercise` opens a specific exercise (the link reviews and cards use) straight in practice.
    // `primeira` marks the first lesson of a first visit, which starts guided (see first-visit).
    searchParams: Promise<{ exercise?: string; primeira?: string }>
}) {
    const resolvedParams = await params
    const resolvedSearch = await searchParams
    const session = await getSession()
    // Protected route: send anonymous users to login instead of a raw 404.
    if (!session) redirect(loginPathFor(`/lessons/${resolvedParams.lessonId}`))

    const outcome = await findLesson(resolvedParams.lessonId, session.apiToken)
    if (!outcome) notFound()
    // The API refused a paid lesson: offer to unlock the course instead of an error.
    const { locale: interfaceLocale, t: interfaceT } = await getI18n()
    if (outcome.status === 'locked') {
        // An API without the course language (older deploy) leaves the screen in the interface one.
        const screen = courseScreen(interfaceLocale, outcome.course.language ?? interfaceLocale)
        return (
            <CourseScreenFrame screen={screen}>
                <LockedLesson course={outcome.course} canRedeem={!isGuestEmail(session.email)} t={screen.t.access.lockedLesson} backLabel={screen.nav.access.lockedLesson.back} />
            </CourseScreenFrame>
        )
    }
    const { lesson } = outcome
    // The lesson, its practice, cards and end screen speak the course language, not the interface's.
    const screen = courseScreen(interfaceLocale, lesson.opening.language)
    const { t } = screen

    const theoryExercise = lesson.exercises.find(e => e.type === 'THEORY' && !e.cardKind)
    const practiceExercise = lesson.exercises.find(e => e.type === 'PRACTICE' && !e.cardKind)
    const cards = lesson.exercises.filter(e => e.cardKind)
    const requested = resolvedSearch.exercise ? lesson.exercises.find(e => e.id === resolvedSearch.exercise) : undefined
    // The lesson shows its line first (the theory, which carries the comments) and then asks
    // for it from memory (the practice). A requested exercise is a review or a card: recall only.
    const selectedExercise = requested ?? practiceExercise ?? theoryExercise
    const watchExercise = !requested && practiceExercise ? theoryExercise : undefined
    const isCard = Boolean(selectedExercise?.cardKind)

    const titleParts = lessonTitleParts(lesson.title, lesson.opening.name)
    const nextLesson = nextLessonInBranch(lesson.opening.lessons, lesson.id)
    // After a card, the next card of the lesson; after the last one, back to its practice.
    const nextCard = isCard ? cards[cards.findIndex(c => c.id === selectedExercise?.id) + 1] : undefined
    // A requested exercise that is due is a review of the day's session: its end leads to the
    // next overdue line (the most overdue first) until the session's quota is used up.
    const review = requested ? await reviewInQueue(requested.id, session.apiToken, session.userId) : null
    const next = review
        ? review.next
            ? { url: reviewHref(review.next), label: plural(screen.locale, review.left, t.lesson.reader.nextReview) }
            : { url: '/painel', label: t.lesson.reader.backToToday }
        : isCard
        ? nextCard
            ? { url: `/lessons/${lesson.id}?exercise=${nextCard.id}`, label: t.lesson.nextCard }
            : { url: `/lessons/${lesson.id}`, label: t.lesson.backToLesson }
        : nextLesson
        ? { url: `/lessons/${nextLesson.id}`, label: t.lesson.nextLesson }
        : lesson.opening.isTutorial
        ? await afterTutorial(lesson.opening.slug, session.apiToken, t)
        : { url: `/openings/${lesson.opening.slug}`, label: t.lesson.nextLesson }

    if (!selectedExercise) {
        return (
            <CourseScreenFrame screen={screen}>
            <div className="flex-1 flex items-center justify-center p-8">
                <div className="bg-surface-card border border-border-default rounded-[16px] p-8 max-w-md w-full text-center shadow-md">
                    <h2 className="font-display font-semibold text-sub text-ink-900 mb-2">{t.lesson.incomplete.title}</h2>
                    <p className="text-ink-500 text-caption">{t.lesson.incomplete.body}</p>
                    <Link href={`/openings/${lesson.opening.slug}`} className="mt-6 inline-flex items-center gap-2 text-accent text-caption font-semibold hover:underline underline-offset-4">
                        <ChevronRight className="w-4 h-4 rotate-180" />
                        {t.lesson.backToPath}
                    </Link>
                </div>
            </div>
            </CourseScreenFrame>
        )
    }

    const toSession = (exercise: typeof selectedExercise) => ({
        id: exercise.id,
        initialFen: exercise.initialFen ?? ChessWrapper.STARTING_FEN,
        moves: exercise.moves,
        intro: exercise.description,
    })

    // "Lição 3" counts the course's lessons in order, as the course index numbers them.
    const lessonNumber = [...lesson.opening.lessons].sort((a, b) => a.order - b.order).findIndex(l => l.id === lesson.id) + 1
    const branch = lesson.opening.lessons.find(l => l.id === lesson.id)?.branch ?? null

    const heading = (
        <div>
            {/* On a phone the page starts right under the board: only the lesson's name, so the
                move and its comment come into view above the footer. The course's name is already
                the way back above the board. */}
            <p className="hidden @4xl:block mb-1.5 text-caption font-semibold uppercase tracking-[0.08em] text-ink-500">
                {branch && (
                    <>
                        <span className="moves normal-case tracking-normal italic"><MoveText text={branch} /></span>
                        {lessonNumber > 0 && " · "}
                    </>
                )}
                {lessonNumber > 0 && format(t.lesson.reader.lessonNumber, { number: lessonNumber })}
            </p>
            <h1 className="font-display font-semibold text-sub @4xl:text-title leading-tight">
                <span className="text-ink-900">{titleParts.name}</span>
            </h1>
            {titleParts.moves && (
                <p className="hidden @4xl:block moves mt-0.5 italic text-caption text-ink-600">
                    <MoveText text={titleParts.moves} />
                </p>
            )}
            {(titleParts.kind === 'trap' || (isCard && selectedExercise.cardKind)) && (
                <div className="mt-3 flex flex-wrap items-center gap-3">
                    {isCard && selectedExercise.cardKind
                        ? <span className="nb-stamp">{t.chess.cardKind[selectedExercise.cardKind]}</span>
                        : <span className="nb-stamp">{t.chess.cardKind.TRAP}</span>}
                    {isCard && (
                        <Link href={`/lessons/${lesson.id}`} className="text-caption font-semibold text-accent hover:underline underline-offset-4">
                            {t.lesson.backToLesson}
                        </Link>
                    )}
                </div>
            )}
        </div>
    )

    return (
        <CourseScreenFrame screen={screen}>
            <div className="flex-1">
                {/* The board is the page's illustration, with its caption; beside it (below it on a
                    phone) the page itself, on plain paper. The board grows with the space but never
                    past the visible height, so the whole position always fits on screen.
                    On a phone the board shrinks on short screens so the move and the first lines
                    of its comment fit above the footer, and it sticks under the top bar while a
                    long comment scrolls beneath it (as Chessable does): reading never hides it.
                    On the end screen the phone's board steps back to a thumbnail, without its
                    caption, so the result and its buttons fit on one screen. */}
                <PageBody compact className="mx-auto w-full max-w-[1360px]">
                    <Link
                        href={`/openings/${lesson.opening.slug}`}
                        aria-label={format(screen.nav.lesson.backToPathOf, { opening: courseName(lesson.opening.name) })}
                        className="mb-1 sm:mb-4 inline-flex min-h-8 sm:min-h-9 items-center gap-1 rounded-[6px] pr-2 text-caption font-semibold text-ink-600 hover:text-ink-900 transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" aria-hidden />
                        {courseName(lesson.opening.name)}
                    </Link>

                    <div data-lesson-sheet className="group/sheet grid grid-cols-1 gap-3 sm:gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(360px,460px)] @7xl:grid-cols-[minmax(0,1fr)_520px] @4xl:gap-10 @4xl:items-start">
                        <figure
                            data-lesson-board
                            className="m-0 flex justify-center min-w-0 sticky top-14 z-[5] -mx-4 px-4 pb-2 bg-surface-app sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:px-0 lg:pb-0 @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pb-0 @4xl:bg-transparent"
                        >
                            <div className="w-full max-w-[max(13rem,calc(100dvh-26rem))] max-lg:@max-4xl:group-has-[#chapter-closing]/sheet:max-w-60 @4xl:max-w-[calc(100dvh-13rem)] lg:max-w-[calc(100dvh-10rem)]">
                                <BoardFrame inked className="w-full aspect-square">
                                    <Board />
                                </BoardFrame>
                                <div className="max-lg:@max-4xl:group-has-[#chapter-closing]/sheet:hidden">
                                    <DiagramCaption />
                                </div>
                            </div>
                        </figure>

                        <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-4 sm:px-8 @4xl:pt-8 @4xl:pb-8">
                            <LessonStartBeacon lessonId={lesson.id} />
                            {/* Keyed by exercise so moving to a card or back starts a fresh session. */}
                            <LessonSession
                                key={selectedExercise.id}
                                heading={heading}
                                margin={<LessonCards lessonId={lesson.id} cards={cards} activeId={selectedExercise.id} t={t} />}
                                watch={watchExercise ? toSession(watchExercise) : null}
                                practice={toSession(selectedExercise)}
                                nextUrl={next.url}
                                nextLabel={next.label}
                                reviewable={!lesson.opening.isTutorial}
                                guided={isGuidedVisit(resolvedSearch)}
                                closingNote={isGuestEmail(session.email) ? <GuestSaveInvite t={interfaceT.common.guest} next={`/openings/${lesson.opening.slug}`} /> : undefined}
                                review={review ? { userId: session.userId, exerciseId: selectedExercise.id, left: review.left } : undefined}
                            />
                        </NotebookSheet>
                    </div>
                </PageBody>
            </div>
        </CourseScreenFrame>
    )
}

async function reviewInQueue(exerciseId: string, token: string, userId: string) {
    // Without the list (API hiccup) the page still works, as a plain card or lesson.
    const due = await apiClient.progress.dueReviews(token).catch((): DueReview[] => [])
    if (!due.some(r => r.exercise.id === exerciseId)) return null
    const reviewed = parseReviewedToday((await cookies()).get(REVIEWED_TODAY_COOKIE)?.value, userId)
    return reviewQueueAfter(due, exerciseId, [...reviewed, exerciseId])
}

// `backLabel` names the header's way out in the interface language; the rest speaks the course's.
function LockedLesson({ course, canRedeem, t: lockedLesson, backLabel }: { course: LockedCourse; canRedeem: boolean; t: Messages['access']['lockedLesson']; backLabel: string }) {
    return (
        <div className="flex-1">
            <PageHeader sticky={false}>
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <Link
                        href={`/openings/${course.slug}`}
                        aria-label={`${backLabel}: ${courseName(course.name)}`}
                        className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-full text-ink-500 hover:text-ink-900 hover:bg-surface-sunken transition-colors"
                    >
                        <ChevronLeft className="w-5 h-5" aria-hidden />
                    </Link>
                    <h1 className="font-display font-semibold text-body sm:text-sub text-ink-900 truncate">{courseName(course.name)}</h1>
                </div>
            </PageHeader>
            <PageBody className="mx-auto w-full max-w-2xl">
                <UnlockCourse description={lockedLesson.title + '.'} canRedeem={canRedeem} />
                <Link
                    href={`/openings/${course.slug}`}
                    className="mt-6 inline-flex items-center gap-2 text-accent text-caption font-semibold hover:underline underline-offset-4"
                >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                    {lockedLesson.back}
                </Link>
            </PageBody>
        </div>
    )
}
