import type { Metadata } from "next"
import { unstable_rethrow } from "next/navigation"
import { isGuestEmail, type SparringCourse } from "@chess-openings/domain"
import SparringBoard from "@/components/chess/SparringBoard"
import { SparringLobby } from "@/components/chess/SparringSetup"
import { ChessWrapper } from "@/lib/chess"
import { apiClient } from "@/lib/api-client"
import { getSession } from "@/lib/session"
import { getI18n } from "@/i18n/server"
import { isLobby } from "@/lib/game-panel"
import { lessonTitleParts } from "@/lib/lesson-title"
import { lessonOfPath, playBackLink } from "@/lib/sparring"
import { DEFAULT_BOT_LEVEL, isBotLevelKey, isGameLevelKey, type BotLevelKey } from "@/lib/sparring-bot"
import { cookies } from "next/headers"
import { trailOptions } from "@/lib/trail"

export async function generateMetadata(): Promise<Metadata> {
    const { t } = await getI18n()
    return { title: t.openings.play.title }
}

type Session = Awaited<ReturnType<typeof getSession>>

// The ends of the lessons the student finished. Without the API the game still works: only the
// "start from a lesson" choice is missing.
async function loadStarts(session: Session): Promise<SparringCourse[]> {
    if (!session) return []
    try {
        const courses = await apiClient.sparring.starts(session.apiToken)
        return courses.map((course) => ({
            ...course,
            starts: course.starts.map((start) => ({ ...start, lessonTitle: lessonTitleParts(start.lessonTitle, course.openingName).name })),
        }))
    } catch (error) {
        unstable_rethrow(error)
        return []
    }
}

// The opponent for the student's strength (see the API's rule), the same the lessons play against.
async function suggestedOpponent(session: Session): Promise<BotLevelKey> {
    if (!session) return DEFAULT_BOT_LEVEL
    return apiClient.sparring.opponent(session.apiToken).then((o) => (isBotLevelKey(o.level) ? o.level : DEFAULT_BOT_LEVEL), () => DEFAULT_BOT_LEVEL)
}

// The game has no page header: like on Lichess and Chess.com, the board takes the whole height, and the
// way back sits in the panel beside it.
export default async function PlayPage({
    searchParams,
}: {
    // `fen` and `color` come from the lesson's "play from this position" button or from the
    // opponent picker; `from` is the lesson to go back to; `level` the opponent; `lesson` the
    // title of the lesson whose end the game starts from and `licao` its id; `n` marks a game asked by the picker;
    // `trocar` opens the picker on its list of opponents.
    searchParams: Promise<{ fen?: string; color?: string; from?: string; level?: string; lesson?: string; licao?: string; n?: string; trocar?: string }>
}) {
    const params = await searchParams
    const { fen, color, from, level, lesson, licao, n } = params
    const session = await getSession()
    const guest = session ? isGuestEmail(session.email) : false
    const userName = session && !guest ? session.name?.trim() || null : null
    const player = color === "black" ? "black" : "white"
    const back = playBackLink(from)

    if (isLobby(params)) {
        const [courses, initialLevel] = await Promise.all([loadStarts(session), isBotLevelKey(level) ? level : suggestedOpponent(session)])
        return (
            <SparringLobby
                courses={courses}
                initialLevel={initialLevel}
                initialColor={player}
                choosing={params.trocar !== undefined}
                back={back}
                guest={guest}
            />
        )
    }

    const initialLevel = isGameLevelKey(level) ? level : DEFAULT_BOT_LEVEL
    const startFen = fen && ChessWrapper.isValidFen(fen) ? fen : ChessWrapper.STARTING_FEN
    const lessonTitle = lesson && fen ? lessonTitleParts(lesson.slice(0, 120), "").name : null
    // A game opened from the trail: the trail as the game starts, so its end can name the next step.
    const trail = back.target === "trail" && session
        ? await apiClient.trail.progress(session.apiToken, trailOptions(await cookies(), session.userId)).catch(() => null)
        : null

    // Named by everything that defines a game, plus the picker's nonce (`n`), so "play" always
    // remounts the board, even with the same position, and a reload finds the game it had.
    const address = `${startFen}:${player}:${initialLevel}:${n ?? ""}`
    return (
        <SparringBoard
            key={address}
            address={address}
            lessonId={(licao && /^[\w-]{1,64}$/.test(licao) ? licao : null) ?? lessonOfPath(from)}
            startFen={startFen}
            player={player}
            level={initialLevel}
            back={back}
            lessonTitle={lessonTitle}
            guest={guest}
            userName={userName}
            trail={trail}
        />
    )
}
