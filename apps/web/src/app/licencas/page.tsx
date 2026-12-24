import type { Metadata } from 'next'
import Link from 'next/link'
import { PublicHeader } from '@/components/layout/PublicHeader'
import { getI18n } from '@/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n()
  return { title: t.licenses.title }
}

// The licence notice of the free software delivered to the browser. Stockfish, Maia and Chessground
// are GPL: whoever receives them is owed the notice, the licence text and the way to the source of
// the exact version shipped. Static: nothing here is fetched.
export default async function LicensesPage() {
  const { t } = await getI18n()
  const l = t.licenses
  const link = 'underline underline-offset-2 text-ink-900 hover:text-act'

  return (
    <div className="min-h-dvh bg-surface-app">
      <PublicHeader homeLabel={l.back} />
      <main className="mx-auto max-w-2xl px-4 sm:px-6 py-10 sm:py-14 flex flex-col gap-8 text-[17px] leading-relaxed text-ink-800">
        <header className="flex flex-col gap-3">
          <h1 className="font-display font-semibold text-[34px] leading-tight text-ink-900">{l.title}</h1>
          <p>{l.intro}</p>
        </header>

        <section aria-labelledby="lic-stockfish" className="flex flex-col gap-2">
          <h2 id="lic-stockfish" className="font-display font-semibold text-[24px] text-ink-900">{l.stockfish.title}</h2>
          <p>{l.stockfish.what}</p>
          <p>{l.stockfish.license}</p>
          <ul className="flex flex-col gap-1 list-disc pl-6">
            <li><a className={link} href="https://github.com/nmrugg/stockfish.js/tree/v19.0.0">{l.stockfish.sourceBuild}</a></li>
            <li><a className={link} href="https://github.com/official-stockfish/Stockfish/tree/sf_19">{l.stockfish.sourceEngine}</a></li>
            <li><a className={link} href="/licencas/gpl-3.0.txt">{l.gplText}</a></li>
          </ul>
        </section>

        <section aria-labelledby="lic-maia" className="flex flex-col gap-2">
          <h2 id="lic-maia" className="font-display font-semibold text-[24px] text-ink-900">{l.maia.title}</h2>
          <p>{l.maia.what}</p>
          <p>{l.maia.license}</p>
          <ul className="flex flex-col gap-1 list-disc pl-6">
            <li><a className={link} href="https://github.com/CSSLab/maia-chess/tree/1303068186418e38e2e1f93f058e8efd9efccefd">{l.maia.source}</a></li>
            <li><a className={link} href="https://github.com/LeelaChessZero/lc0">{l.maia.sourceFormat}</a></li>
            <li><a className={link} href="/licencas/gpl-3.0.txt">{l.gplText}</a></li>
          </ul>
        </section>

        <section aria-labelledby="lic-chessground" className="flex flex-col gap-2">
          <h2 id="lic-chessground" className="font-display font-semibold text-[24px] text-ink-900">{l.chessground.title}</h2>
          <p>{l.chessground.what}</p>
          <p>{l.chessground.license}</p>
          <ul className="flex flex-col gap-1 list-disc pl-6">
            <li><a className={link} href="https://github.com/lichess-org/chessground/tree/v9.2.1">{l.chessground.source}</a></li>
            <li><a className={link} href="/licencas/gpl-3.0.txt">{l.gplText}</a></li>
          </ul>
        </section>

        <section aria-labelledby="lic-others" className="flex flex-col gap-2">
          <h2 id="lic-others" className="font-display font-semibold text-[24px] text-ink-900">{l.others.title}</h2>
          <p>{l.others.items}</p>
          <p>{l.others.fonts}</p>
          <ul className="flex flex-col gap-1 list-disc pl-6">
            <li><a className={link} href="/licencas/avisos.txt">{l.others.notices}</a></li>
          </ul>
        </section>

        <section aria-labelledby="lic-drawings" className="flex flex-col gap-2">
          <h2 id="lic-drawings" className="font-display font-semibold text-[24px] text-ink-900">{l.drawings.title}</h2>
          <p>{l.drawings.pieces}</p>
          <p>{l.drawings.data}</p>
          <ul className="flex flex-col gap-1 list-disc pl-6">
            <li><a className={link} href="https://database.lichess.org/#puzzles">{l.drawings.puzzles}</a></li>
            <li><a className={link} href="https://github.com/lichess-org/chess-openings">{l.drawings.openings}</a></li>
          </ul>
        </section>

        <Link href="/" className={link}>{l.back}</Link>
      </main>
    </div>
  )
}
