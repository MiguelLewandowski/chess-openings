import type { Metadata } from "next"
import { cache } from "react"
import { ChallengeLesson } from "@/components/challenge/ChallengeLessonLoader"
import { LessonFrame } from "@/components/chess/LessonFrame"
import { LessonAssistant } from "@/components/assistant/LessonAssistantLoader"
import LessonSession from "@/components/chess/LessonSession"
import { FirstPosition } from "@/components/chess/FirstPosition"
import { MemoryStart } from "@/components/chess/MemorySheet"
import { openingGameHref } from "@/lib/sparring"
import { LessonStartBeacon } from "@/components/metrics/LessonStartBeacon"
import { apiClient } from "@/lib/api-client"
import { getSession } from "@/lib/session"
import { ChessWrapper } from "@/lib/chess"
import { ClientMessages } from "@/i18n/ClientMessages"
import { notFound, redirect } from "next/navigation"
import { ChevronLeft, ChevronRight } from "lucide-react"
import Link from "next/link"
import { PageBody, PageHeader } from "@/components/layout/Page"
import { LessonCards } from "@/components/chess/LessonCards"
import { CourseScreenFrame } from "@/components/chess/CourseScreenFrame"
import { courseScreen } from "@/lib/course-language"
import { lessonShortTitle } from "@/lib/profile"
import { lessonTitleParts } from "@/lib/lesson-title"
import { isGuestEmail, isStartingPosition, lessonQuestions, nextLessonAfter, studentMoveCount, trailStepOfLesson } from "@chess-openings/domain"
import { lessonIdeas } from "@/lib/lesson-closing"
import { alongPath } from "@/lib/lesson-steps"
import { wayOnToNextLesson, type WayOn } from "@/lib/lesson-way-on"
import { coachVoice } from "@/lib/coach-voice"
import { UnlockCourse } from "@/components/UnlockCourse"
import { afterFreeLesson, offerAtEnd, type LockedCourse } from "@/lib/course-access"
import { courseInvite, courseLine, type CourseInviteView } from "@/lib/course-invite"
import { CourseInvite } from "@/components/course/CourseInvite"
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
import { PreviewNote } from "@/components/course/PreviewNote"
import { PreviewStrip } from "@/components/course/PreviewStrip"
import { ReportMistake } from "@/components/chess/ReportMistake"
import { tutorialEnd } from "@/lib/tutorial-end"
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
    // `relampago` and `volta` carry a quick review between lessons (see quick-review).
    searchParams: Promise<{ exercise?: string; trilha?: string; relampago?: string; volta?: string }>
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
        // On sale: the book, its price and one button. Otherwise there is only the code.
        const opening = outcome.course.price || outcome.course.offer?.buyUrl ? await apiClient.openings.findBySlug(outcome.course.slug, session.apiToken).catch(() => null) : null
        const invite = opening && courseInvite(opening, 'licao', screen.locale, screen.t)
        return (
            <CourseScreenFrame screen={screen}>
                <LockedLesson course={outcome.course} invite={invite} t={screen.t.access} backLabel={screen.nav.access.lockedLesson.back} />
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
    // The trail as the lesson opens: its end compares with it to name the next step and a phase
    // this lesson closes. Without it (API hiccup) the end still leads to the trail. A lesson of the
    // rules is a step of the trail wherever it was opened from, for whoever follows the trail.
    const trailVisit = isTrailVisit(resolvedSearch)
    const cookieStore = await cookies()
    // The day's due cards tell a line on its day, its place in the queue and the quick review a
    // lesson's end may offer. Without the list (API hiccup) the page still works, as a plain lesson.
    const [trailRead, due] = await Promise.all([
        trailVisit || (lesson.opening.isTutorial && !resolvedSearch.exercise)
            ? apiClient.trail.progress(session.apiToken, trailOptions(cookieStore, session.userId)).catch(() => null)
            : null,
        apiClient.progress.dueReviews(session.apiToken).catch((): DueReview[] => []),
    ])
    // An exercise asked for by its address (a review, a card), or the lesson's own line on its day.
    const requested = resolvedSearch.exercise
        ? lesson.exercises.find(e => e.id === resolvedSearch.exercise)
        : practiceExercise && due.some(r => r.exercise.id === practiceExercise.id) ? practiceExercise : undefined
    // The lesson plays its line first (the theory, which carries the comments) and then asks
    // for it from memory (the practice).
    const selectedExercise = requested ?? practiceExercise ?? theoryExercise
    const watchExercise = practiceExercise && selectedExercise === practiceExercise ? theoryExercise : undefined
    const isCard = Boolean(selectedExercise?.cardKind)
    // Outside the lines of the opening the lesson is played along its arrow, once. A tutorial keeps the
    // practice its author wrote for it. An API without the parts (older deploy) has only lines.
    const once = (lesson.part ?? 'LINES') !== 'LINES' && watchExercise !== undefined

    const titleParts = lessonTitleParts(lesson.title, lesson.opening.name)
    const { next: nextLesson, offer: rest } = afterFreeLesson(lesson.opening, lesson, nextLessonAfter(lesson.opening.lessons, lesson.id))
    const fromTrail = trailVisit || followsTrail(trailRead, trailAnswers(cookieStore, session.userId))
    const trail = fromTrail ? trailRead : null
    // The last free lesson of a course the student does not have ends offering the rest.
    const offers = offerAtEnd(rest, { requested: Boolean(requested), fromTrail })
    const sells = offers === 'whole'
    // After a card, the next card of the lesson; after the last one, back to its practice.
    const nextCard = isCard ? cards[cards.findIndex(c => c.id === selectedExercise?.id) + 1] : undefined
    // A requested exercise that is due is a review of the day's session: its end leads to the
    // next overdue line (the most overdue first) until the session's quota is used up.
    const isGuest = isGuestEmail(session.email)
    const hasPawn = !lesson.opening.isTutorial && selectedExercise?.type === 'PRACTICE' && !isCard && !once
    // The end of a lesson whose line will come back is the moment to ask about the e-mail. Asked for
    // together with the reads below; without an answer (API hiccup) the lesson ends as usual.
    const askReminder = hasPawn && !requested && !isGuest ? apiClient.reminders.preference(session.apiToken).then(({ ask }) => ask, () => false) : false
    // Read together with the rest; without an answer (API hiccup) the lesson ends as usual.
    const onSale = offers ? apiClient.openings.findBySlug(lesson.opening.slug, session.apiToken).catch(() => null) : null
    const reviewedToday = parseReviewedToday(cookieStore.get(REVIEWED_TODAY_COOKIE)?.value, session.userId)
    const quickRun = requested ? parseQuickRun(resolvedSearch) : null
    const review = requested && due.some(r => r.exercise.id === requested.id)
        ? reviewQueueAfter(quickRun ? shortestFirst(due) : due, requested.id, [...reviewedToday, requested.id])
        : null
    const quickNext = quickRun ? quickRunNext(quickRun, review?.next ?? null) : null
    const afterLesson = wayOnToNextLesson({ next: nextLesson, closed: rest === 'whole', queue: reviewQueueAfter(due, selectedExercise?.id ?? '', reviewedToday), locale: screen.locale, t })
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
        : isCard
        ? nextCard
            ? { url: `/lessons/${lesson.id}?exercise=${nextCard.id}`, label: t.lesson.nextCard }
            : { url: `/lessons/${lesson.id}`, label: t.lesson.backToLesson }
        : afterLesson
        ? afterLesson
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

    const dueNow = requested && due.find(r => r.exercise.id === requested.id)
    const leftBook = dueNow?.leftBook
    const toSession = (exercise: typeof selectedExercise) => ({
        id: exercise.id,
        initialFen: exercise.initialFen ?? ChessWrapper.STARTING_FEN,
        moves: exercise.moves,
        // A line a game brought back says so as it opens. It names no move: the page would mark its
        // square on the board, as if it were the one to play.
        intro: exercise.id === requested?.id && leftBook ? t.chess.sparring.book.cameBack : exercise.description,
    })

    // A line from the first move, long enough to start a game from (two moves of the student).
    const isOpeningLine =
        hasPawn && isStartingPosition(selectedExercise.initialFen ?? ChessWrapper.STARTING_FEN) && studentMoveCount(selectedExercise.moves) >= 2
    // A lesson's end may slip in a quick review of the cards due today, before the next lesson;
    // never the lesson just played (the list was read before its run is saved). A guest is not
    // offered one: their end screen invites them to keep the progress.
    const quickReview = lessonQuickReview({
        userId: session.userId,
        isGuest,
        requested: Boolean(requested),
        fromTrail,
        due,
        reviewedToday,
        playing: selectedExercise.id,
        back: next.url,
    })
    const ideas = theoryExercise ? { ...lessonIdeas(theoryExercise.moves), otherwise: lesson.next?.otherwise } : undefined
    // Without a promise of its own, a lesson opens with the start of its plan.
    const promise = lesson.promise ?? (ideas?.idea ? coachVoice(ideas.idea).said : null)
    const backHref = fromTrail ? TRAIL_PATH : `/openings/${lesson.opening.slug}`
    const backLabel = fromTrail ? t.trail.backToTrail : format(screen.nav.lesson.backToPathOf, { opening: courseName(lesson.opening.name) })
    const stamp = titleParts.kind === 'trap' ? t.chess.cardKind.TRAP : null

    // The author of a draft writes what they would change on the strip above the board.
    const isDraft = lesson.opening.access?.status === 'DRAFT'
    const lessonName = isCard ? selectedExercise.title : lesson.title

    // A card is a stop inside its lesson: its way out is the lesson, not the course.
    const back = isCard
        ? { href: `/lessons/${lesson.id}`, label: t.lesson.backToLesson }
        : { href: backHref, label: backLabel }

    // A lesson with other replies is asked for on its whole tree, so the line from memory can take one
    // of them: on its day, the way drawn among those already seen; else, the lesson's own line.
    const paths = watchExercise ? lesson.paths : null
    // Played once, it is the practice that is done at its end: the run is kept and recorded under it.
    const watch = watchExercise ? { ...toSession(watchExercise), ...(once && { id: selectedExercise.id }) } : null
    const practice = toSession(selectedExercise)
    const line = {
        watch,
        practice: watch && paths ? { ...practice, moves: review ? alongPath(watch.moves, paths.next) : watch.moves } : practice,
        knownMoves: lesson.knownMoves,
    }
    // The moves worth thinking about are asked in the middle of the line, with the author's card if any.
    const questions = watchExercise && Object.fromEntries(
        lessonQuestions({ moves: watchExercise.moves, initialFen: watchExercise.initialFen, knownMoves: lesson.knownMoves, cards, playedOnce: once })
            .map(({ move, card }) => [move.fen, card?.description ?? null]),
    )
    // A line that changed since the student practised it is new to them, on its day too: shown first.
    const changed = lesson.changed && watchExercise !== undefined && !once
    const fromMemory = Boolean(requested) && !changed && !once
    const opensByEnd = line.watch !== null && !fromMemory
    const run = review && dueNow ? { userId: session.userId, exerciseId: selectedExercise.id, left: review.left, daysAway: dueNow.daysAway, paths: { seen: (lesson.paths?.seen ?? 1) + Number(changed && lesson.paths !== null), total: lesson.paths?.total ?? 1 } } : undefined
    const place = { title: titleParts.name, back, stamp }
    // Whoever knows what an opening is goes to the next lesson, and nothing is recorded for this one.
    const isWelcome = lesson.part === 'START' && lesson.opening.lessons[0]?.id === lesson.id
    const skip = isWelcome && nextLesson && rest !== 'whole' && !fromTrail ? { href: `/lessons/${nextLesson.id}`, label: t.play.open.skip } : null
    const opening = await onSale
    const invite = opening && sells ? courseInvite(opening, 'fim', screen.locale, t) : null
    const teaser = opening && !sells ? courseLine(opening, screen.locale, t) : null

    const strip = isDraft && (
        <PreviewStrip>
            <PreviewNote course={courseName(lesson.opening.name)} lessonId={lesson.id} lesson={lessonName} />
        </PreviewStrip>
    )
    if (selectedExercise.challenges?.length) {
        return (
            <CourseScreenFrame screen={screen} strip={strip}>
                <main className="flex-1">
                    <LessonStartBeacon lessonId={lesson.id} />
                    <ChallengeLesson
                        key={selectedExercise.id}
                        exerciseId={selectedExercise.id}
                        challenges={selectedExercise.challenges}
                        takeaway={selectedExercise.description}
                        place={place}
                        skip={skip}
                        nextUrl={next.url}
                        nextLabel={next.label}
                        trail={trail}
                        trailStep={trail ? trailStepOfLesson(trail, lesson.id) : null}
                        invite={isGuest && <GuestSaveInvite t={interfaceT.common.guest} next={`/openings/${lesson.opening.slug}`} />}
                        notice={isDraft || Boolean(screen.notice)}
                    />
                </main>
            </CourseScreenFrame>
        )
    }

    return (
        <CourseScreenFrame
            screen={screen}
            strip={strip}
        >
            <main className="flex-1">
                <LessonStartBeacon lessonId={lesson.id} />
                <LessonFrame
                    notice={isDraft || Boolean(screen.notice)}
                    recallOnly={!opensByEnd}
                    first={<FirstPosition {...line} at={opensByEnd ? 'end' : 'start'} label={opensByEnd ? t.play.open.kicker : t.lesson.reader.start} />}
                >
                    {/* Keyed by exercise so moving to a card or back starts a fresh session. */}
                    <LessonSession
                        key={selectedExercise.id}
                        place={place}
                        margin={
                            <>
                                {lesson.videoUrl && !isCard && (
                                    <a href={lesson.videoUrl} target="_blank" rel="noopener" className="link-pen">
                                        {t.access.author.video}
                                    </a>
                                )}
                                <LessonCards lessonId={lesson.id} cards={once ? [] : cards} activeId={selectedExercise.id} t={t} />
                                {!isDraft && <ReportMistake course={courseName(lesson.opening.name)} lesson={lessonName} className="mt-3 inline-flex min-h-11 items-center" />}
                            </>
                        }
                        opening={{ from: fromTrail ? backLabel : courseName(lesson.opening.name), promise, again: Boolean(practiceExercise?.played) && !changed, changed, once, skip }}
                        {...line}
                        questions={questions}
                        deviation={paths?.fresh && paths.freshReply ? { path: paths.fresh, reply: paths.freshReply } : null}
                        fromMemory={fromMemory}
                        once={once ? { takeaway: practiceExercise?.description ?? ideas?.idea ?? null } : undefined}
                        next={isCard ? null : lesson.next}
                        nextUrl={next.url}
                        nextLabel={next.label}
                        reviewable={!lesson.opening.isTutorial && !once}
                        hasPawn={hasPawn}
                        ideas={hasPawn ? ideas : undefined}
                        playHref={isOpeningLine ? openingGameHref(lesson.opening.slug, lesson.id) : null}
                        invites={{
                            account: isGuest && <GuestSaveInvite t={interfaceT.common.guest} next={`/openings/${lesson.opening.slug}`} />,
                            // The first place of all: the rest of the course goes there, before any other.
                            email: teaser ? (
                                <Link href={teaser.href} className="ls-link">
                                    {teaser.label}
                                </Link>
                            ) : (await askReminder) && <ReminderQuestion t={interfaceT.reminders.question} />,
                        }}
                        offer={invite && <CourseInvite invite={invite} />}
                        review={run}
                        trail={trail}
                        trailStep={trail ? trailStepOfLesson(trail, lesson.id) : null}
                        // Not even decided when the course takes its place: it would count as offered.
                        quickReview={teaser ? undefined : quickReview}
                        // A page that opens from memory is already drawn by the server.
                        loading={line.watch && fromMemory && <MemoryStart place={place} {...line} instructed={lesson.opening.isTutorial} review={run} />}
                    />
                    {lesson.assistant && (
                        <ClientMessages locale={screen.locale} areas={['assistant']}>
                            <LessonAssistant />
                        </ClientMessages>
                    )}
                </LessonFrame>
            </main>
        </CourseScreenFrame>
    )
}

// `backLabel` names the header's way out in the interface language; the rest speaks the course's.
function LockedLesson({ course, invite, t, backLabel }: { course: LockedCourse; invite: CourseInviteView | null; t: Messages['access']; backLabel: string }) {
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
                {invite ? (
                    <>
                        <h2 className="font-display text-title font-medium leading-tight text-ink-900 text-pretty">{t.lockedLesson.title}</h2>
                        <CourseInvite invite={invite} className="mt-5 max-w-md" />
                    </>
                ) : (
                    <UnlockCourse description={t.lockedLesson.title + '.'} t={t} />
                )}
                <Link
                    href={`/openings/${course.slug}`}
                    className="mt-6 inline-flex items-center gap-2 text-accent text-caption font-semibold hover:underline underline-offset-4"
                >
                    <ChevronLeft className="w-4 h-4" aria-hidden />
                    {t.lockedLesson.back}
                </Link>
            </PageBody>
        </div>
    )
}
