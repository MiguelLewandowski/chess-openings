'use client'

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Trash2, Loader2 } from "lucide-react";
import type { Language, OpeningSummary } from "@chess-openings/domain";
import { deleteOpening } from "@/app/actions/opening.actions";
import { isStyleArchetype, type StyleArchetype } from "@/lib/archetypes";
import { percent } from "@/lib/profile";
import { COURSE_LANGUAGE_BADGE, type CourseCover } from "@/lib/course-cover";
import { cn } from "@/lib/cn";
import { useI18n } from "@/i18n/client";
import { format, formatNumber, plural } from "@/i18n/format";
import { Badge } from "@/components/ui";
import { MiniBoard } from "@/components/chess/MiniBoard";
import { MoveText } from "@/components/chess/MoveText";
import { courseName } from "@/lib/course-name";

// The archetype lives in localStorage, which exists only in the browser. Reading it through
// useSyncExternalStore lets the server render `null` and the client render the stored value
// without a setState inside an effect — which would queue a second render on every card.
// Nothing writes the key while this page is mounted, so `subscribe` has nothing to observe.
const NEVER_CHANGES = () => () => {};
const readStoredStyle = () => localStorage.getItem('chess_style_archetype');
const noStyleOnServer = () => null;

// A course in the catalog, set like a book cover: the position that defines the opening, its
// name, what it teaches, and how far the student went.
export default function OpeningCard({
    opening,
    cover,
    promise,
    completedLessons,
    canDelete,
    languageBadge = false,
}: {
    opening: OpeningSummary;
    cover: CourseCover | null;
    promise: string | null;
    // Lessons done on this course (on the chosen path of a family); null when unknown.
    completedLessons: number | null;
    canDelete: boolean;
    // On the "In other languages" shelf: the card says its language. Its texts already follow
    // the course (the shelf sets it), so the card never mixes two languages.
    languageBadge?: boolean;
}) {
    const { t: messages, locale } = useI18n();
    const t = messages.openings;
    const saved = useSyncExternalStore(NEVER_CHANGES, readStoredStyle, noStyleOnServer);
    const userStyle: StyleArchetype | null = isStyleArchetype(saved) ? saved : null;
    const isMatch = userStyle && opening.styleTags?.includes(userStyle);

    const hasPaths = opening.paths.length > 1;
    const chosen = hasPaths ? opening.chosenStyle : null;
    const total = opening.lessons.length;
    const done = completedLessons ?? 0;

    return (
        <div className="group relative">
            <Link
                href={`/openings/${opening.slug}`}
                className={cn(
                    "flex h-full flex-col rounded-[14px] bg-surface-card border border-border-subtle overflow-hidden shadow-sm",
                    "transition-[box-shadow,border-color,transform] duration-200 ease-(--ease-out) hover:shadow-lg hover:border-border-default motion-safe:hover:-translate-y-1 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.99] motion-safe:active:duration-100",
                    "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-(--focus-ring)",
                )}
            >
                {/* The cover: the position, on the same walnut as the lesson board. */}
                <div className="bg-(--board-frame) p-4 sm:p-5">
                    {cover ? (
                        <MiniBoard
                            fen={cover.fen}
                            orientation={cover.player}
                            label={format(t.catalog.positionAfter, { name: courseName(opening.name), moves: cover.moves })}
                            className="w-full max-w-[260px] mx-auto shadow-none border-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-(--ease-out) motion-safe:group-hover:scale-[1.02]"
                        />
                    ) : (
                        <div className="aspect-square w-full max-w-[260px] mx-auto rounded-[6px] bg-surface-sunken" aria-hidden />
                    )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                    {languageBadge && <CourseLanguageBadge language={opening.language} className="mb-2 self-start" />}
                    <h2 lang={opening.language} className="font-display font-semibold text-[24px] leading-tight text-ink-900">
                        {courseName(opening.name)}
                    </h2>
                    {cover && (
                        <p className="moves italic text-[17px] text-ink-600 mt-0.5">
                            <MoveText text={cover.moves} language={opening.language} />
                        </p>
                    )}
                    {promise && (
                        <p className="mt-3 text-[14px] text-ink-700 leading-relaxed line-clamp-3">
                            <MoveText text={promise} language={opening.language} />
                        </p>
                    )}

                    <div className="mt-auto pt-5">
                        {done > 0 && (
                            <div
                                className="h-1 w-full rounded-full bg-surface-sunken overflow-hidden mb-2.5"
                                role="progressbar"
                                aria-label={format(t.catalog.progressIn, { name: courseName(opening.name) })}
                                aria-valuenow={percent(done, total)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div className={cn("h-full rounded-full", done === total ? "bg-reward" : "bg-success")} style={{ width: `${percent(done, total)}%` }} />
                            </div>
                        )}
                        <p className="text-[13px] text-ink-500">
                            {done > 0
                                ? format(t.catalog.lessonsDone, { done: formatNumber(locale, done), total: formatNumber(locale, total) })
                                : plural(locale, total, t.card.lessons)}
                            {cover && `, ${t.side[cover.player]}`}
                            {hasPaths &&
                                (chosen
                                    ? `, ${format(t.card.chosenPath, { style: t.styles[chosen].label.toLowerCase() })}`
                                    : `, ${format(t.card.paths, { count: formatNumber(locale, opening.paths.length) })}`)}
                        </p>
                        {isMatch && <p className="mt-1 text-[13px] font-semibold text-success">{t.card.styleMatch}</p>}
                    </div>
                </div>
            </Link>

            {canDelete && <DeleteOpeningButton opening={opening} className="absolute top-2 right-2" />}
        </div>
    );
}

// Deleting is an admin action; the API enforces it too, the flag only keeps the button away from
// students. A family entry stands for one of its paths (the chosen one, or the calmest):
// deleting removes that path only, so the confirmation names it.
// Which language a course is written in, said in that language ("In English"), for a course
// that is not in the language of the interface: the student knows before opening it.
export function CourseLanguageBadge({ language, className }: { language: Language; className?: string }) {
    return (
        <Badge lang={language} className={className}>
            {COURSE_LANGUAGE_BADGE[language]}
        </Badge>
    );
}

export function DeleteOpeningButton({ opening, className }: { opening: OpeningSummary; className?: string }) {
    const { t: messages } = useI18n();
    const t = messages.openings.card;
    const [isDeleting, setIsDeleting] = useState(false);
    const deletedName = opening.paths.find((path) => path.id === opening.id)?.name ?? opening.name;

    const handleDelete = async () => {
        if (!window.confirm(format(t.confirmDelete, { name: deletedName }))) return;
        setIsDeleting(true);
        const result = await deleteOpening(opening.id);
        if (!result.success) {
            alert(result.error);
            setIsDeleting(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className={cn("p-2 rounded-[6px] bg-surface-card/90 text-ink-500 hover:text-danger hover:bg-danger-soft transition-colors", className)}
            title={format(t.delete, { name: deletedName })}
            aria-label={format(t.delete, { name: deletedName })}
        >
            {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
        </button>
    );
}
