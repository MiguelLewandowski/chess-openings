import type { Metadata } from "next"
import Link from "next/link"
import { ChevronLeft } from "lucide-react"
import SparringBoard from "@/components/chess/SparringBoard"
import { PageBody, PageHeader, PageTitle } from "@/components/layout/Page"
import { ChessWrapper } from "@/lib/chess"
import { getI18n } from "@/i18n/server"
import { playBackLink } from "@/lib/sparring"

export async function generateMetadata(): Promise<Metadata> {
    const { t } = await getI18n()
    return { title: t.openings.play.title }
}

export default async function PlayPage({
    searchParams,
}: {
    // `fen` and `color` come from the lesson's "play from this position" button; `from` is the
    // lesson to go back to.
    searchParams: Promise<{ fen?: string; color?: string; from?: string }>
}) {
    const [{ fen, color, from }, { t: messages }] = await Promise.all([searchParams, getI18n()])
    const t = messages.openings.play
    const startFen = fen && ChessWrapper.isValidFen(fen) ? fen : ChessWrapper.STARTING_FEN
    const player = color === "black" ? "black" : "white"
    const back = playBackLink(from)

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
                {/* Keyed by the position so opening another one starts a fresh game. */}
                <SparringBoard key={`${startFen}:${player}`} startFen={startFen} player={player} back={back} />
            </PageBody>
        </div>
    )
}
