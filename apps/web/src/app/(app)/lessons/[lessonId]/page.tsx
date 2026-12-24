import type { Metadata } from "next"
import { cache, type CSSProperties } from "react"
import Board from "@/components/chess/Board"
import BoardFrame from "@/components/chess/BoardFrame"
import { BoardResizeHandle } from "@/components/chess/BoardResizeHandle"
import LessonSession from "@/components/chess/LessonSession"
import { openingGameHref } from "@/lib/sparring"
import { LessonStartBeacon } from "@/components/metrics/LessonStartBeacon"
import { SoundToggle } from "@/components/habit/SoundToggle"
import { NotebookSheet } from "@/components/notebook"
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
import { lessonTitleParts } from "@/lib/lesson-title"
import { isGuestEmail, isStartingPosition, nextLessonAfter, studentMoveCount, trailStepOfLesson } from "@chess-openings/domain"
import { lessonIdeas } from "@/lib/lesson-closing"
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
import { GuestSaveInvite } from "@/components/GuestSaveInvite"
import { ReminderQuestion } from "@/components/chess/ReminderQuestion"
import { ReportMistake } from "@/components/chess/ReportMistake"
import { tutorialEnd } from "@/lib/tutorial-end"
import { sanToLanguage } from "@/lib/notation-words"
import { TRAIL_PATH, followsTrail, isTrailVisit, trailAnswers, trailOptions } from "@/lib/trail"
import { lessonQuickReview, parseQuickRun, quickRunNext, shortestFirst } from "@/lib/quick-review"

// The tab title and the page need the same lesson: cache() makes it one request.
const findLesson = cache((id: string, token: string) => apiClient.lessons.open(id, token))

// The last lesson of a tutorial leads on: to the next tutorial, or, after the last one, to the
// catalog to pick an opening. Without the catalog (API down), the catalog page is still right.
async function afterTutorial(slug: string, token: string, t: Messages): Promise<{ url: string; label: string }> {
    const catalog = await apiClient.openings.findAll(token).catch(() => [])
    const end = tutorialEnd(catalog, slug)
    return end.kind === 'tutorial' ? { url: end.url, label: format(t.lesson.nextCourse, { name: end.name }) } : { url: end.url, label: t.lesson.chooseOpening }
}

// Where the end of the run leads.
interface WayOn {
    url: string
    label: string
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
    // `trilha` marks a step of the beginner's trail: its end and its way back lead to the trail.
    // `seguir` marks a card opened from the lesson's end: its own end goes on to the next lesson.
    // `relampago` and `volta` carry a quick review between lessons (see quick-review).
    searchParams: Promise<{ exercise?: string; trilha?: string; relampago?: string; volta?: string; seguir?: string }>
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
    const nextLesson = nextLessonAfter(lesson.opening.lessons, lesson.id)
    // The trail as the lesson opens: its end compares with it to name the next step and a phase
    // this lesson closes. Without it (API hiccup) the end still leads to the trail. A lesson of the
    // rules is a step of the trail wherever it was opened from, for whoever follows the trail.
    const trailVisit = isTrailVisit(resolvedSearch)
    const cookieStore = await cookies()
    const trailRead = trailVisit || (lesson.opening.isTutorial && !requested)
        ? await apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null)
        : null
    const fromTrail = trailVisit || followsTrail(trailRead, trailAnswers(cookieStore, session.userId))
    const trail = fromTrail ? trailRead : null
    // The end of the lesson's line leads to its critical position, while it was never played: the
    // moment the line prepares. The card's end then goes on to the next lesson.
    const critical = !requested && !fromTrail ? cards.find(c => c.cardKind === 'CRITICAL' && !c.played) : undefined
    const leadsOn = isCard && resolvedSearch.seguir === '1'
    // After a card, the next card of the lesson; after the last one, back to its practice.
    const nextCard = isCard ? cards[cards.findIndex(c => c.id === selectedExercise?.id) + 1] : undefined
    // A requested exercise that is due is a review of the day's session: its end leads to the
    // next overdue line (the most overdue first) until the session's quota is used up.
    const isGuest = isGuestEmail(session.email)
    const hasPawn = !lesson.opening.isTutorial && selectedExercise?.type === 'PRACTICE' && !isCard
    // The end of a lesson whose line will come back is the moment to ask about the e-mail. Asked for
    // together with the reads below; without an answer (API hiccup) the lesson ends as usual.
    const askReminder = hasPawn && !requested && !isGuest ? apiClient.reminders.preference(session.apiToken).then(({ ask }) => ask, () => false) : false
    // The day's due cards: for a review, its place in the queue; for a lesson, the quick review
    // its end may offer. A trail step offers none: the beginner follows the trail.
    // Without the list (API hiccup) the page still works, as a plain card or lesson.
    const due = requested || !fromTrail ? await apiClient.progress.dueReviews(session.apiToken).catch((): DueReview[] => []) : []
    const reviewedToday = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId)
    const quickRun = requested ? parseQuickRun(resolvedSearch) : null
    const review = requested && due.some(r => r.exercise.id === requested.id)
        ? reviewQueueAfter(quickRun ? shortestFirst(due) : due, requested.id, [...reviewedToday, requested.id])
        : null
    const quickNext = quickRun ? quickRunNext(quickRun, review?.next ?? null) : null
    const next: WayOn = fromTrail
        ? { url: TRAIL_PATH, label: t.trail.backToTrail }
        : quickNext
        ? quickNext.left > 0
            ? { url: quickNext.url, label: plural(screen.locale, quickNext.left, t.lesson.reader.quick.nextCard) }
            : { url: quickNext.url, label: t.lesson.reader.quick.back }
        : review
        ? review.next
            ? { url: reviewHref(review.next), label: plural(screen.locale, review.left, t.lesson.reader.nextReview) }
            : { url: '/painel', label: t.lesson.reader.closeDay }
        : critical
        ? { url: `/lessons/${lesson.id}?exercise=${critical.id}&seguir=1`, label: t.lesson.critical }
        : isCard && !leadsOn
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

    const leftBook = requested ? due.find(r => r.exercise.id === requested.id)?.leftBook : null
    const toSession = (exercise: typeof selectedExercise) => ({
        id: exercise.id,
        initialFen: exercise.initialFen ?? ChessWrapper.STARTING_FEN,
        moves: exercise.moves,
        // A line a game brought back says so as it opens, without giving the book's move away.
        intro: exercise.id === requested?.id && leftBook ? format(t.chess.sparring.book.cameBack, { move: sanToLanguage(leftBook.played, lesson.opening.language) }) : exercise.description,
    })

    // A line from the first move, long enough to start a game from (two moves of the student).
    const isOpeningLine =
        hasPawn && isStartingPosition(selectedExercise.initialFen ?? ChessWrapper.STARTING_FEN) && studentMoveCount(selectedExercise.moves) >= 2
    // A lesson's end may slip in a quick review of the cards due today, before the next lesson;
    // never the lesson just played (the list was read before its run is saved). A guest is not
    // offered one: their end screen invites them to keep the progress.
    // Nor before the lesson's critical position: it waits for the end of that card.
    const quickReview = critical ? undefined : lessonQuickReview({
        userId: session.userId,
        isGuest,
        requested: Boolean(requested) && !leadsOn,
        fromTrail,
        due,
        reviewedToday,
        playing: selectedExercise.id,
        back: next.url,
    })
    const backHref = fromTrail ? TRAIL_PATH : `/openings/${lesson.opening.slug}`
    const backLabel = fromTrail ? t.trail.backToTrail : format(screen.nav.lesson.backToPathOf, { opening: courseName(lesson.opening.name) })
    const stamp = isCard && selectedExercise.cardKind
        ? t.chess.cardKind[selectedExercise.cardKind]
        : titleParts.kind === 'trap' ? t.chess.cardKind.TRAP : null

    const heading = (
        <div>
            {/* From the two-column layout the way back to the course heads the lesson's name; on a
                phone it sits above the board. The lesson's number, its branch and its moves are not
                repeated here: the line is under "Ver mais" and the board shows the position. */}
            <p className="hidden @4xl:flex mb-1 text-caption font-semibold">
                <Link
                    href={backHref}
                    aria-label={backLabel}
                    className="-ml-1 inline-flex items-center gap-0.5 rounded-[6px] pr-1 text-ink-600 hover:text-ink-900 transition-colors"
                >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                    {fromTrail ? t.trail.backToTrail : courseName(lesson.opening.name)}
                </Link>
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="font-display font-semibold text-sub leading-tight">
                    <span className="text-ink-900">{titleParts.name}</span>
                </h1>
                {stamp && <span className="nb-stamp">{stamp}</span>}
                {lesson.videoUrl && !isCard && (
                    <a href={lesson.videoUrl} target="_blank" rel="noopener" className="link-pen text-caption">
                        {t.access.author.video}
                    </a>
                )}
                {isCard && (
                    <Link href={`/lessons/${lesson.id}`} className="text-caption font-semibold text-accent hover:underline underline-offset-4">
                        {t.lesson.backToLesson}
                    </Link>
                )}
            </div>
        </div>
    )

    return (
        <CourseScreenFrame screen={screen}>
            <div className="flex-1">
                {/* The board is the page's illustration; beside it (below it on a
                    phone) the page itself, on plain paper. The board grows with the space but never
                    past the visible height, so the whole position always fits on screen.
                    On a phone the board shrinks on short screens so the move and the first lines
                    of its comment fit above the footer, and it sticks under the top bar while a
                    long comment scrolls beneath it (as Chessable does): reading never hides it.
                    On the end screen the phone's board steps back to a thumbnail,
                    so the result and its buttons fit on one screen. */}
                <PageBody compact className="w-full">
                    {/* Above the board only on a phone or a narrow window; from the two-column
                        layout the way back lives in the lesson's header. */}
                    <div className="mb-1 sm:mb-4 flex items-center justify-between gap-3 @4xl:hidden">
                        <Link
                            href={backHref}
                            aria-label={backLabel}
                            className="inline-flex min-h-8 sm:min-h-9 items-center gap-1 rounded-[6px] pr-2 text-caption font-semibold text-ink-600 hover:text-ink-900 transition-colors"
                        >
                            <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden />
                            {/* Beside the guest's note and the sound switch a long name takes two lines at
                                most, so the board stays where it was. */}
                            <span className="line-clamp-2">{fromTrail ? t.trail.backToTrail : courseName(lesson.opening.name)}</span>
                        </Link>
                        <div className="flex shrink-0 items-center gap-2">
                            {isGuest && (
                                <p lang={interfaceLocale} className="text-caption text-ink-600">
                                    {interfaceT.common.guest.name} ·{' '}
                                    <Link href="/register" className="link-pen">{interfaceT.common.guest.createAccount}</Link>
                                </p>
                            )}
                            <SoundToggle className="-my-1 -mr-2" />
                        </div>
                    </div>

                    {/* From the two-column layout the lesson fits the screen without scrolling, as on
                        Lichess and Chessable: the board is as large as the height allows (or the width
                        left beside the page's minimum), the page sits right beside it and takes the
                        rest, and only the page's text scrolls inside it (see LessonReader). The student
                        can make the board smaller with the handle at its corner (`--board-pref`, never
                        under 280px nor past what fits), and the page takes the space it frees. The sheet's
                        height is the screen minus the body's padding (2rem on a computer, 3rem below
                        lg), the phone bar below lg (3.5rem) and the course-language notice when there
                        is one. Nothing else is reserved: nothing sits under
                        the board, and the page keeps at least 22rem, 20px away from it. */}
                    <div
                        data-lesson-sheet
                        style={screen.notice ? ({ '--lesson-notice': '2.25rem' } as CSSProperties) : undefined}
                        className="group/sheet grid grid-cols-1 gap-3 sm:gap-6 [--lesson-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-2rem-var(--lesson-notice,0px)),calc(100cqw-22rem-1.25rem))] max-lg:[--lesson-board:min(max(280px,var(--board-pref,100000px)),calc(100dvh-6.5rem-var(--lesson-notice,0px)),calc(100cqw-22rem-1.25rem))] @4xl:grid-cols-[var(--lesson-board)_minmax(22rem,1fr)] @4xl:grid-rows-[minmax(0,1fr)] @4xl:justify-center @4xl:gap-5 @4xl:h-[calc(100dvh-2rem-var(--lesson-notice,0px))] max-lg:@4xl:h-[calc(100dvh-6.5rem-var(--lesson-notice,0px))]"
                    >
                        <figure
                            data-lesson-board
                            className="m-0 flex justify-center min-w-0 sticky top-14 z-[5] -mx-4 px-4 pb-2 bg-surface-app sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:px-0 lg:pb-0 @4xl:static @4xl:mx-0 @4xl:px-0 @4xl:pb-0 @4xl:bg-transparent"
                        >
                            <div className="w-full max-w-[max(13rem,calc(100dvh-26rem))] max-lg:@max-4xl:group-has-[#chapter-closing]/sheet:max-w-60 lg:@max-4xl:max-w-[calc(100dvh-10rem)] @4xl:max-w-none">
                                <div className="relative">
                                    <BoardFrame inked className="w-full aspect-square">
                                        <Board />
                                    </BoardFrame>
                                    <BoardResizeHandle className="hidden @4xl:flex" />
                                </div>
                            </div>
                        </figure>

                        <NotebookSheet ruled={false} as="section" className="min-w-0 px-5 pt-4 pb-4 sm:px-8 @4xl:flex @4xl:flex-col @4xl:min-h-0 @4xl:overflow-hidden @4xl:px-6 @4xl:pt-5 @4xl:pb-5">
                            <LessonStartBeacon lessonId={lesson.id} />
                            {/* Keyed by exercise so moving to a card or back starts a fresh session. */}
                            <LessonSession
                                key={selectedExercise.id}
                                heading={heading}
                                margin={
                                    <>
                                        <LessonCards lessonId={lesson.id} cards={cards} activeId={selectedExercise.id} t={t} />
                                        <ReportMistake course={courseName(lesson.opening.name)} lesson={isCard ? selectedExercise.title : lesson.title} className="self-start" />
                                    </>
                                }
                                watch={watchExercise ? toSession(watchExercise) : null}
                                practice={toSession(selectedExercise)}
                                nextUrl={next.url}
                                nextLabel={next.label}
                                reviewable={!lesson.opening.isTutorial}
                                hasPawn={hasPawn}
                                ideas={hasPawn && theoryExercise ? lessonIdeas(theoryExercise.moves) : undefined}
                                playHref={isOpeningLine ? openingGameHref(lesson.opening.slug, lesson.id) : null}
                                closingNote={
                                    isGuest ? (
                                        <GuestSaveInvite t={interfaceT.common.guest} next={`/openings/${lesson.opening.slug}`} />
                                    ) : (await askReminder) ? (
                                        <ReminderQuestion t={interfaceT.reminders.question} />
                                    ) : undefined
                                }
                                review={review ? { userId: session.userId, exerciseId: selectedExercise.id, left: review.left } : undefined}
                                trail={trail}
                                trailStep={trail ? trailStepOfLesson(trail, lesson.id) : null}
                                quickReview={quickReview}
                            />
                        </NotebookSheet>
                    </div>
                </PageBody>
            </div>
        </CourseScreenFrame>
    )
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
                <UnlockCourse description={lockedLesson.title + '.'} canRedeem={canRedeem} offer={course.offer} place="licao" />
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
