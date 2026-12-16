import type { Metadata } from "next"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import { unstable_rethrow } from "next/navigation"
import type { SparringCourse } from "@chess-openings/domain"
import SparringBoard from "@/components/chess/SparringBoard"
import { PageBody, PageHeader, PageTitle } from "@/components/layout/Page"
import { ChessWrapper } from "@/lib/chess"
import { apiClient } from "@/lib/api-client"
import { getSession } from "@/lib/session"
import { getI18n } from "@/i18n/server"
import { playBackLink } from "@/lib/sparring"
import { DEFAULT_BOT_LEVEL, isBotLevelKey } from "@/lib/sparring-bot"

export async function generateMetadata(): Promise<Metadata> {
    const { t } = await getI18n()
    return { title: t.openings.play.title }
}

// The ends of the lessons the student finished. Without the API the game still works: only the
// "start from a lesson" list is empty.
async function loadStarts(): Promise<SparringCourse[]> {
    const session = await getSession()
    if (!session) return []
    try {
        return await apiClient.sparring.starts(session.apiToken)
    } catch (error) {
        unstable_rethrow(error)
        return []
    }
}

export default async function PlayPage({
    searchParams,
}: {
    // `fen` and `color` come from the lesson's "play from this position" button or from the
    // start picker; `from` is the lesson to go back to; `level` the opponent; `lesson` the title
    // of the lesson whose end the game starts from.
    searchParams: Promise<{ fen?: string; color?: string; from?: string; level?: string; lesson?: string; n?: string }>
}) {
    const [{ fen, color, from, level, lesson, n }, { t: messages }, courses] = await Promise.all([searchParams, getI18n(), loadStarts()])
    const t = messages.openings.play
    const startFen = fen && ChessWrapper.isValidFen(fen) ? fen : ChessWrapper.STARTING_FEN
    const player = color === "black" ? "black" : "white"
    const initialLevel = isBotLevelKey(level) ? level : DEFAULT_BOT_LEVEL
    const back = playBackLink(from)
    const lessonTitle = lesson && fen ? lesson.slice(0, 120) : null

    return (
        <div className="flex-1">
            <PageHeader>
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <Link
                        href={back.href}
                        aria-label={back.target === "lesson" ? t.back : t.backToOpenings}
                        className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-full text-ink-500 hover:text-ink-900 hover:bg-surface-sunken transition-colors"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </Link>
                    <PageTitle subtitle={t.subtitle}>{t.title}</PageTitle>
                </div>
            </PageHeader>

            <PageBody>
                {/* Keyed by everything that defines a game, plus the start picker's nonce (`n`), so
                    "start the game" always remounts the board, even with the same position. */}
                <SparringBoard
                    key={`${startFen}:${player}:${initialLevel}:${n ?? ""}`}
                    startFen={startFen}
                    player={player}
                    initialLevel={initialLevel}
                    back={back}
                    courses={courses}
                    lessonTitle={lessonTitle}
                />
            </PageBody>
        </div>
    )
}
