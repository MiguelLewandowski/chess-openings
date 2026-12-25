'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { GamePlatform, SavedGameMistakes } from '@chess-openings/domain'
import { TickedChoice } from '@/components/notebook'
import { Button, buttonClasses } from '@/components/ui'
import { loadMistakeGamesAction, saveMistakesAction } from '@/app/actions/mistakes.actions'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { PLATFORM_LABEL } from '@/lib/diagnosis'
import { ENGINE_FIRST_MS, ENGINE_SEARCH_MS, findMistakes, withTimeouts, type MistakeAnalysis, type MistakeProgress } from '@/lib/mistake-analysis'
import { saveMistakeAccount, useMistakeAccount } from '@/lib/mistake-account'
import { StockfishEngine } from '@/lib/stockfish'

const PLATFORMS: GamePlatform[] = ['lichess', 'chesscom']

type Step =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'analyzing'; progress: MistakeProgress }
  | { kind: 'saving' }
  | { kind: 'done'; saved: number; inRepertoire: number; found: number; partial: boolean; stopped?: boolean; refused: SavedGameMistakes['refused'] | null }
  | { kind: 'failed'; reason: 'not-found' | 'busy' | 'error' | 'no-games' | 'engine'; platform: GamePlatform; retryAfter?: number | null }

// "Find my mistakes": the API hands over the player's last games, Stockfish looks for the costly
// moves here in the browser (in a Web Worker, so the page stays usable), and what it finds goes
// back to the API, which checks it against the real games before keeping it as cards.
export function MistakeImporter() {
  const { t, locale } = useI18n()
  const m = t.mistakes.import
  const router = useRouter()
  const account = useMistakeAccount()
  // The site ticked now; until one is, the one of the saved account.
  const [ticked, setTicked] = useState<GamePlatform | null>(null)
  const platform = ticked ?? account?.platform ?? 'lichess'
  const [step, setStep] = useState<Step>({ kind: 'idle' })
  const stop = useRef(false)
  const engine = useRef<StockfishEngine | null>(null)

  useEffect(
    () => () => {
      stop.current = true
      engine.current?.terminate()
    },
    [],
  )

  async function run(platform: GamePlatform, username: string) {
    stop.current = false
    saveMistakeAccount({ platform, username })
    setStep({ kind: 'loading' })
    const loaded = await loadMistakeGamesAction(platform, username).catch(() => ({ status: 'error' as const }))
    if (loaded.status !== 'ok') {
      const retryAfter = loaded.status === 'busy' ? loaded.retryAfter : null
      setStep({ kind: 'failed', reason: loaded.status === 'not-found' || loaded.status === 'busy' ? loaded.status : 'error', platform, retryAfter })
      return
    }
    const { games, partial } = loaded.value
    if (games.length === 0) {
      setStep({ kind: 'failed', reason: 'no-games', platform })
      return
    }

    let analysis: MistakeAnalysis
    try {
      engine.current ??= new StockfishEngine()
      const timed = withTimeouts(engine.current, { firstMs: ENGINE_FIRST_MS, eachMs: ENGINE_SEARCH_MS })
      analysis = await findMistakes(games, timed, (progress) => setStep({ kind: 'analyzing', progress }), () => stop.current)
    } catch {
      // A hung or broken engine is thrown away: the next try starts a fresh one.
      engine.current?.terminate()
      engine.current = null
      setStep({ kind: 'failed', reason: 'engine', platform })
      return
    }
    if (analysis.mistakes.length === 0) {
      setStep({ kind: 'done', saved: 0, inRepertoire: 0, found: 0, partial, stopped: analysis.stopped, refused: null })
      return
    }
    setStep({ kind: 'saving' })
    const found = analysis.mistakes.map(({ gameId, ply, bestMove, kind, piece }) => ({ gameId, ply, bestMove, kind, piece }))
    const saved = await saveMistakesAction(platform, username, found).catch(() => ({ status: 'error' as const }))
    if (saved.status !== 'ok') {
      setStep({ kind: 'failed', reason: saved.status === 'busy' ? 'busy' : 'error', platform, retryAfter: saved.status === 'busy' ? saved.retryAfter : null })
      return
    }
    setStep({ kind: 'done', saved: saved.value.saved, inRepertoire: saved.value.inRepertoire, found: found.length, partial, refused: saved.value.refused })
    router.refresh()
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const username = String(data.get('usuario') ?? '').trim()
    void run(platform, username)
  }

  const busy = step.kind === 'loading' || step.kind === 'analyzing' || step.kind === 'saving'

  return (
    <section aria-label={m.title} className="max-w-[640px] text-body leading-9">
      {/* The saved account arrives after the first paint: the key remounts the form with it. */}
      <form key={account ? `${account.platform}:${account.username}` : 'new'} onSubmit={onSubmit}>
        <TickedChoice label={m.where} value={platform} onChoose={setTicked} disabled={busy} options={PLATFORMS.map((value) => ({ value, label: PLATFORM_LABEL[value] }))} />
        <label htmlFor="usuario-erros" className="block text-ink-700">{m.username}</label>
        <div className="flex flex-col gap-3 pb-3 sm:flex-row sm:pb-6">
          <input
            id="usuario-erros"
            name="usuario"
            required
            disabled={busy}
            defaultValue={account?.username ?? ''}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            pattern="[A-Za-z0-9_\-]{2,30}"
            title={m.usernameRule}
            placeholder={m.placeholder}
            className="h-12 w-full rounded-[6px] bg-paper px-3.5 text-[17px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] placeholder:text-ink-400 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)] sm:flex-1"
          />
          <button type="submit" disabled={busy} className={buttonClasses({ size: 'lg' })}>
            {step.kind === 'done' || step.kind === 'failed' ? m.again : m.submit}
          </button>
        </div>
        <p className="text-ink-600">{m.detail}</p>
      </form>

      <div aria-live="polite">
        {step.kind === 'loading' && <p className="text-ink-700">{m.loading}</p>}
        {step.kind === 'analyzing' && (
          <div>
            <p className="text-ink-700">
              {format(m.analyzing, { done: Math.min(step.progress.gamesDone + 1, step.progress.games), total: step.progress.games })}
            </p>
            <div
              role="progressbar"
              aria-label={m.title}
              aria-valuemin={0}
              aria-valuemax={step.progress.games}
              aria-valuenow={step.progress.gamesDone}
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-100"
            >
              <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${(100 * step.progress.gamesDone) / Math.max(1, step.progress.games)}%` }} />
            </div>
            <p className="text-ink-600">{plural(locale, step.progress.found, m.found)}</p>
            <Button
              variant="secondary"
              size="md"
              className="mt-3"
              onClick={() => {
                stop.current = true
                // The search in flight ends now instead of at its depth.
                engine.current?.cancel()
              }}
            >
              {m.stop}
            </Button>
          </div>
        )}
        {step.kind === 'saving' && <p className="text-ink-700">{m.saving}</p>}
        {step.kind === 'done' && (
          <div>
            <p className="font-display text-[22px] text-ink-900">
              {step.found === 0 ? (step.stopped ? m.stoppedNone : m.noneFound) : step.saved === 0 ? m.noneNew : plural(locale, step.saved, m.saved)}
            </p>
            {step.inRepertoire > 0 && <p className="text-ink-600">{plural(locale, step.inRepertoire, m.inRepertoire)}</p>}
            {step.partial && <p className="text-ink-600">{m.partial}</p>}
            {step.refused && step.refused.gameGone > 0 && <p className="text-ink-600">{plural(locale, step.refused.gameGone, m.refusedGone)}</p>}
            {step.refused && step.refused.notConfirmed > 0 && <p className="text-ink-600">{plural(locale, step.refused.notConfirmed, m.refusedOther)}</p>}
            {step.refused && step.refused.overLimit > 0 && <p className="text-ink-600">{plural(locale, step.refused.overLimit, m.refusedLimit)}</p>}
          </div>
        )}
        {step.kind === 'failed' && (
          <p className="text-margin-ink">
            {step.reason === 'not-found'
              ? format(m.notFound, { platform: PLATFORM_LABEL[step.platform] })
              : step.reason === 'busy'
                ? step.retryAfter
                  ? format(m.busyIn, { seconds: step.retryAfter })
                  : m.busy
                : step.reason === 'engine'
                  ? m.engineFailed
                : step.reason === 'no-games'
                  ? m.noGames
                  : m.error}
          </p>
        )}
      </div>
    </section>
  )
}
