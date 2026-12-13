import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { DueReview } from '@/lib/api-client';
import { MoveText } from '@/components/chess/MoveText';
import { lessonTitleParts } from '@/lib/lesson-title';
import { buttonClasses } from '@/components/ui';
import { getI18n } from '@/i18n/server';
import { plural } from '@/i18n/format';
import { courseName } from '@/lib/course-name';
import { messagesFor } from '@/i18n/messages';

const VISIBLE = 3;

// The reviews due today, above the catalog: the first few by name and the button that starts
// with the oldest. Only rendered when there is something to review.
export default async function DueToday({ reviews }: { reviews: DueReview[] }) {
    const dueCount = reviews.length;
    if (dueCount === 0) return null;
    const { t: messages, locale } = await getI18n();
    const t = messages.openings.dueToday;

    const first = reviews[0];
    const visible = reviews.slice(0, VISIBLE);
    const hidden = dueCount - visible.length;
    // This is a Server Component: it renders once per request, so reading the clock here is
    // deterministic within a render and never causes a hydration mismatch. The rule targets
    // impure calls in client render, which does not apply.
    // eslint-disable-next-line react-hooks/purity
    const now = Date.now();

    return (
        <section aria-labelledby="revisoes-hoje" className="mb-10 sm:mb-12 rounded-[14px] border border-reward/35 bg-reward-subtle px-5 py-5 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 id="revisoes-hoje" className="font-display font-semibold text-[24px] text-ink-900 leading-tight">
                        {plural(locale, dueCount, t.title)}
                    </h2>
                    <p className="text-[14px] text-ink-600 mt-0.5">
                        {t.text}
                    </p>
                </div>
                <Link
                    href={`/lessons/${first.exercise.lesson.id}?exercise=${first.exercise.id}`}
                    className={buttonClasses({ variant: 'warning', size: 'lg', className: 'shrink-0' })}
                >
                    {t.start}
                </Link>
            </div>

            <ul className="mt-4 divide-y divide-reward/20 border-t border-reward/20">
                {visible.map((review) => {
                    const daysOverdue = Math.max(0, Math.floor((now - new Date(review.nextReview).getTime()) / 86_400_000));
                    const lesson = review.exercise.lesson;
                    const { name } = lessonTitleParts(lesson.title, lesson.opening.name);
                    // Each review is a line of a course: all of it in the course language, so the
                    // lesson name never sits next to an interface word ("cavalo para c6, critical").
                    const language = lesson.opening.language;
                    const course = messagesFor(language);
                    const kind = review.exercise.cardKind ? course.chess.cardKind[review.exercise.cardKind].toLowerCase() : null;

                    return (
                        <li key={review.exercise.id} lang={language}>
                            <Link
                                href={`/lessons/${lesson.id}?exercise=${review.exercise.id}`}
                                className="group flex items-center justify-between gap-4 py-3 text-ink-900"
                            >
                                <span className="min-w-0">
                                    <span className="block text-[15px] font-semibold group-hover:text-accent transition-colors">
                                        <MoveText text={name} language={lesson.opening.language} />
                                        {kind && <span className="font-normal text-ink-600">, {kind}</span>}
                                    </span>
                                    <span className="block text-[13px] text-ink-600 truncate">{courseName(lesson.opening.name)}</span>
                                </span>
                                <span className="flex items-center gap-2 shrink-0 text-[13px] text-ink-600">
                                    {daysOverdue > 0 && plural(language, daysOverdue, course.openings.dueToday.overdue)}
                                    <ChevronRight className="w-4 h-4 text-ink-400 group-hover:text-accent transition-colors" aria-hidden />
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
            {hidden > 0 && (
                <p className="pt-3 border-t border-reward/20 text-[13px] text-ink-600">
                    {plural(locale, hidden, t.more)}
                </p>
            )}
        </section>
    );
}
