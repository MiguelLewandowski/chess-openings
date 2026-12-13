'use client'

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Trash2, Loader2 } from "lucide-react";
import { OPENING_STYLE_LABELS, type OpeningSummary } from "@chess-openings/domain";
import { deleteOpening } from "@/app/actions/opening.actions";
import { isStyleArchetype, type StyleArchetype } from "@/lib/archetypes";
import { percent } from "@/lib/profile";
import { sideLabel, type CourseCover } from "@/lib/course-cover";
import { cn } from "@/lib/cn";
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
}: {
    opening: OpeningSummary;
    cover: CourseCover | null;
    promise: string | null;
    // Lessons done on this course (on the chosen path of a family); null when unknown.
    completedLessons: number | null;
    canDelete: boolean;
}) {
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
                            label={`${courseName(opening.name)}: posição depois de ${cover.moves}`}
                            className="w-full max-w-[260px] mx-auto shadow-none border-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-(--ease-out) motion-safe:group-hover:scale-[1.02]"
                        />
                    ) : (
                        <div className="aspect-square w-full max-w-[260px] mx-auto rounded-[6px] bg-surface-sunken" aria-hidden />
                    )}
                </div>

                <div className="flex flex-1 flex-col p-5">
                    <h2 className="font-display font-semibold text-[24px] leading-tight text-ink-900">{courseName(opening.name)}</h2>
                    {cover && (
                        <p className="moves italic text-[17px] text-ink-600 mt-0.5">
                            <MoveText text={cover.moves} />
                        </p>
                    )}
                    {promise && (
                        <p className="mt-3 text-[14px] text-ink-700 leading-relaxed line-clamp-3">
                            <MoveText text={promise} />
                        </p>
                    )}

                    <div className="mt-auto pt-5">
                        {done > 0 && (
                            <div
                                className="h-1 w-full rounded-full bg-surface-sunken overflow-hidden mb-2.5"
                                role="progressbar"
                                aria-label={`Progresso em ${courseName(opening.name)}`}
                                aria-valuenow={percent(done, total)}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div className={cn("h-full rounded-full", done === total ? "bg-reward" : "bg-success")} style={{ width: `${percent(done, total)}%` }} />
                            </div>
                        )}
                        <p className="text-[13px] text-ink-500">
                            {done > 0 ? `${done} de ${total} lições feitas` : `${total} ${total === 1 ? "lição" : "lições"}`}
                            {cover && `, ${sideLabel(cover.player)}`}
                            {hasPaths && (chosen ? `, caminho ${OPENING_STYLE_LABELS[chosen].toLowerCase()}` : `, ${opening.paths.length} caminhos`)}
                        </p>
                        {isMatch && <p className="mt-1 text-[13px] font-semibold text-success">Combina com o seu estilo</p>}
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
export function DeleteOpeningButton({ opening, className }: { opening: OpeningSummary; className?: string }) {
    const [isDeleting, setIsDeleting] = useState(false);
    const deletedName = opening.paths.find((path) => path.id === opening.id)?.name ?? opening.name;

    const handleDelete = async () => {
        if (!window.confirm(`Tem certeza que deseja excluir "${deletedName}"? Esta ação não pode ser desfeita.`)) return;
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
            title={`Excluir ${deletedName}`}
            aria-label={`Excluir ${deletedName}`}
        >
            {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
        </button>
    );
}
