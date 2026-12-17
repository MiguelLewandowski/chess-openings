'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import type { GamePlatform, SavedGameMistakes } from '@chess-openings/domain'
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
  | { kind: 'done'; saved: number; found: number; partial: boolean; stopped?: boolean; refused: SavedGameMistakes['refused'] | null }
  | { kind: 'failed'; reason: 'not-found' | 'busy' | 'error' | 'no-games' | 'engine'; platform: GamePlatform; retryAfter?: number | null }

// "Find my mistakes": the API hands over the player's last games, Stockfish looks for the costly
// moves here in the browser (in a Web Worker, so the page stays usable), and what it finds goes
// back to the API, which checks it against the real games before keeping it as cards.
export function MistakeImporter() {
  const { t, locale } = useI18n()
  const m = t.mistakes.import
  const router = useRouter()
  const account = useMistakeAccount()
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
      setStep({ kind: 'done', saved: 0, found: 0, partial, stopped: analysis.stopped, refused: null })
      return
    }
    setStep({ kind: 'saving' })
    const found = analysis.mistakes.map(({ gameId, ply, bestMove, kind, piece }) => ({ gameId, ply, bestMove, kind, piece }))
    const saved = await saveMistakesAction(platform, username, found).catch(() => ({ status: 'error' as const }))
    if (saved.status !== 'ok') {
      setStep({ kind: 'failed', reason: saved.status === 'busy' ? 'busy' : 'error', platform, retryAfter: saved.status === 'busy' ? saved.retryAfter : null })
      return
    }
    setStep({ kind: 'done', saved: saved.value.saved, found: found.length, partial, refused: saved.value.refused })
    router.refresh()
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const platform = data.get('plataforma') === 'chesscom' ? 'chesscom' : 'lichess'
    const username = String(data.get('usuario') ?? '').trim()
    void run(platform, username)
  }

  const busy = step.kind === 'loading' || step.kind === 'analyzing' || step.kind === 'saving'

  return (
    <section aria-labelledby="buscar-partidas" className="mt-14">
      <h2 id="buscar-partidas" className="font-display font-medium text-[28px] text-ink-900">{m.title}</h2>
      <p className="mt-1 max-w-[62ch] text-[17px] leading-relaxed text-ink-600">{m.detail}</p>

      {/* The saved account arrives after the first paint: the key remounts the form with it. */}
      <form key={account ? `${account.platform}:${account.username}` : 'new'} onSubmit={onSubmit} className="mt-5 max-w-[640px] rounded-[2px] bg-surface-card p-4 sm:p-5 shadow-(--shadow-paper)">
        <fieldset disabled={busy}>
          <legend className="smallcaps-garamond text-[20px] text-ink-600 mb-2">{m.where}</legend>
          <div className="grid grid-cols-2 gap-2">
            {PLATFORMS.map((value) => (
              <label
                key={value}
                className="flex items-center gap-2.5 h-11 px-3.5 rounded-[8px] border border-border-default bg-surface-raised cursor-pointer text-[17px] font-medium text-ink-800 has-[:checked]:border-accent has-[:checked]:bg-accent-subtle has-[:checked]:text-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/40"
              >
                <input type="radio" name="plataforma" value={value} defaultChecked={value === (account?.platform ?? 'lichess')} className="accent-(--color-accent)" />
                {PLATFORM_LABEL[value]}
              </label>
            ))}
          </div>

          <label htmlFor="usuario-erros" className="smallcaps-garamond block text-[20px] text-ink-600 mt-4 mb-2">
            {m.username}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="usuario-erros"
              name="usuario"
              required
              defaultValue={account?.username ?? ''}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              pattern="[A-Za-z0-9_\-]{2,30}"
              title={m.usernameRule}
              placeholder={m.placeholder}
              className="w-full sm:flex-1 h-12 px-3.5 rounded-[8px] border border-border-default bg-surface-card text-[17px] text-ink-900 placeholder:text-ink-300 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
            <button type="submit" className={buttonClasses({ size: 'lg' })}>
              {step.kind === 'done' || step.kind === 'failed' ? m.again : m.submit}
            </button>
          </div>
        </fieldset>
        <p className="mt-3 text-[17px] text-ink-500 leading-relaxed">{m.engineNote}</p>
      </form>

      <div aria-live="polite" className="mt-4 max-w-[640px]">
        {step.kind === 'loading' && <p className="text-[17px] text-ink-700">{m.loading}</p>}
        {step.kind === 'analyzing' && (
          <div>
            <p className="text-[17px] text-ink-700">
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
            <p className="mt-2 text-[17px] text-ink-600">{plural(locale, step.progress.found, m.found)}</p>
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
        {step.kind === 'saving' && <p className="text-[17px] text-ink-700">{m.saving}</p>}
        {step.kind === 'done' && (
          <div>
            <p className="font-display text-[22px] text-ink-900">
              {step.found === 0 ? (step.stopped ? m.stoppedNone : m.noneFound) : step.saved === 0 ? m.noneNew : plural(locale, step.saved, m.saved)}
            </p>
            {step.partial && <p className="mt-1 text-[17px] text-ink-600">{m.partial}</p>}
            {step.refused && step.refused.gameGone > 0 && <p className="mt-1 text-[17px] text-ink-600">{plural(locale, step.refused.gameGone, m.refusedGone)}</p>}
            {step.refused && step.refused.notConfirmed > 0 && <p className="mt-1 text-[17px] text-ink-600">{plural(locale, step.refused.notConfirmed, m.refusedOther)}</p>}
            {step.refused && step.refused.overLimit > 0 && <p className="mt-1 text-[17px] text-ink-600">{plural(locale, step.refused.overLimit, m.refusedLimit)}</p>}
          </div>
        )}
        {step.kind === 'failed' && (
          <p className="text-[17px] text-margin-ink">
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
