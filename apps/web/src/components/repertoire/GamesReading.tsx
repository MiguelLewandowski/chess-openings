'use client'

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from 'react'
import { RATING_BANDS, isBandAbove, type GamePlatform, type PieceColor, type RatingBand, type RepertoireClimb, type RepertoireGames, type RepertoirePage } from '@chess-openings/domain'
import { chooseBandAction, climbAction, keepAnswerAction, openGapAction, readGamesAction } from '@/app/actions/repertoire.actions'
import { TickedChoice } from '@/components/notebook'
import { buttonClasses } from '@/components/ui'
import { useI18n } from '@/i18n/client'
import { format, plural } from '@/i18n/format'
import { PLATFORM_LABEL } from '@/lib/diagnosis'
import { saveMistakeAccount, useMistakeAccount } from '@/lib/mistake-account'
import { cn } from '@/lib/cn'
import type { PlatformCall } from '@/lib/platform-call'
import { boardAfter, chesscomText, judgeOwnMove, numbered, ratingText, repeatedText, withoutMove } from '@/lib/repertoire'
import { answerOr } from '@/lib/server-action'
import { BoardFigure } from './BoardFigure'
import { ClimbTable } from './ClimbTable'

const PLATFORMS: GamePlatform[] = ['lichess', 'chesscom']

type Failure = { platform: GamePlatform; reason: 'not-found' | 'busy' | 'error' | 'no-games'; retryAfter?: number | null }

type Step =
  | { kind: 'account'; failure: Failure | null }
  | { kind: 'band'; read: RepertoireGames; platform: GamePlatform }
  | { kind: 'moves'; moves: RepertoireGames['moves']; at: number; kept: number }
  | { kind: 'done'; kept: number }
  | { kind: 'climb'; climb: RepertoireClimb }

interface GamesReadingProps {
  page: RepertoirePage
  onPage: (page: RepertoirePage) => void
  // Back to the page, on the side worth looking at.
  onClose: (side: PieceColor) => void
}

// The student's own games: against whom to measure them and what they already play. Everything is
// proposed and confirmed one by one, and the games themselves are not kept.
export default function GamesReading({ page, onPage, onClose }: GamesReadingProps) {
  const { t, locale } = useI18n()
  const g = t.repertoire.games
  const [step, setStep] = useState<Step>({ kind: 'account', failure: null })
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  // The band the student had when they came in: what "moved up" is measured from.
  const [before] = useState(page.bandSource ? page.band : null)

  function read(platform: GamePlatform, username: string) {
    saveMistakeAccount({ platform, username })
    startTransition(async () => {
      const result: PlatformCall<RepertoireGames> = await answerOr(readGamesAction(platform, username), { status: 'error' })
      if (result.status !== 'ok') return setStep({ kind: 'account', failure: { platform, reason: result.status, retryAfter: result.status === 'busy' ? result.retryAfter : null } })
      if (result.value.games === 0) return setStep({ kind: 'account', failure: { platform, reason: 'no-games' } })
      setStep({ kind: 'band', read: result.value, platform })
    })
  }

  function chooseBand(band: RatingBand, { moves }: RepertoireGames) {
    startTransition(async () => {
      setError(null)
      const fresh = await answerOr(chooseBandAction(band, 'GAMES'), null)
      if (!fresh) return setError(t.repertoire.keep.failed)
      onPage(fresh)
      if (moves.length > 0) return setStep({ kind: 'moves', moves, at: 0, kept: 0 })
      await finish(0, band)
    })
  }

  function keep(step: Extract<Step, { kind: 'moves' }>) {
    const { color, line, san } = step.moves[step.at]
    startTransition(async () => {
      setError(null)
      const result = await answerOr(keepAnswerAction({ color, line, move: san, source: 'GAMES', band: page.band }), { ok: false as const, reason: 'failed' as const })
      if (!result.ok) return setError(result.reason === 'too-many-guests' ? t.auth.errors.tooManyGuests : t.repertoire.keep.failed)
      onPage(result.page)
      await goOn({ ...step, kept: step.kept + 1 })
    })
  }

  // What came after a move they do not play goes with it.
  function skip(step: Extract<Step, { kind: 'moves' }>) {
    startTransition(() => goOn({ ...step, moves: withoutMove(step.moves, step.at) }))
  }

  async function goOn(step: Extract<Step, { kind: 'moves' }>) {
    if (step.at + 1 < step.moves.length) return setStep({ ...step, at: step.at + 1 })
    await finish(step.kept, page.band)
  }

  async function finish(kept: number, band: RatingBand) {
    const climb = before && isBandAbove(band, before) ? await answerOr(climbAction(before), null) : null
    setStep(climb ? { kind: 'climb', climb } : { kind: 'done', kept })
  }

  function answerFirst({ became, band }: RepertoireClimb) {
    startTransition(async () => {
      const [first] = became
      const fresh = first && (await answerOr(openGapAction(first.line, band), null))
      if (fresh) onPage(fresh)
      onClose(first?.color ?? page.side)
    })
  }

  const back = (
    <button type="button" disabled={pending} onClick={() => onClose(page.side)} className="link-pen min-h-11 cursor-pointer self-center text-[16px]">
      {g.back}
    </button>
  )

  if (step.kind === 'account') {
    return (
      <Reading title={g.title}>
        <AccountForm busy={pending} failure={step.failure} onRead={read} back={back} />
      </Reading>
    )
  }

  if (step.kind === 'band') {
    const { rating, games, partial } = step.read
    return (
      <Reading title={rating ? ratingText(g.band, locale, rating, step.platform) : plural(locale, games, g.band.few)}>
        <BandForm key={rating?.band} suggested={rating?.band ?? null} unsure={rating !== null && rating.lichess === null} busy={pending} onChoose={(band) => chooseBand(band, step.read)} back={back} />
        {partial && <p className="text-[16px] leading-snug text-ink-600">{g.partial}</p>}
        {error && <Problem>{error}</Problem>}
      </Reading>
    )
  }

  if (step.kind === 'moves') {
    return <MoveToConfirm key={step.at} step={step} busy={pending} error={error} onKeep={() => keep(step)} onSkip={() => skip(step)} />
  }

  if (step.kind === 'climb') {
    const { band, became } = step.climb
    return (
      <Reading wide title={`${format(g.climb.title, { band: g.climb.to[band] })} ${plural(locale, became.length, g.climb.became)}`}>
        {became.length > 0 && <ClimbTable climb={step.climb} />}
        <button type="button" disabled={pending} onClick={() => answerFirst(step.climb)} className={buttonClasses({ size: 'lg', className: 'lg:self-start' })}>
          {became.length > 0 ? g.climb.first : g.done.back}
        </button>
      </Reading>
    )
  }

  return (
    <Reading title={step.kept > 0 ? plural(locale, step.kept, g.done.kept) : g.done.none}>
      <p className="text-[18px] leading-snug">{step.kept > 0 ? g.done.practice : g.done.noneDetail}</p>
      <button type="button" onClick={() => onClose(page.side)} className={buttonClasses({ size: 'lg', className: 'lg:self-start' })}>
        {g.done.back}
      </button>
    </Reading>
  )
}

function Title({ children }: { children: string }) {
  return (
    <h1 aria-live="polite" className="font-display text-[25px] short-phone:text-[22px] font-semibold leading-[1.16] text-balance text-ink-900 lg:text-[32px]">
      {children}
    </h1>
  )
}

function Reading({ title, wide = false, children }: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex flex-col gap-4 py-2 ${wide ? '' : 'max-w-[680px]'}`}>
      <Title>{title}</Title>
      {children}
    </div>
  )
}

function Problem({ children }: { children: string }) {
  return (
    <p role="alert" className="text-[16px] leading-snug text-ribbon-ink">
      {children}
    </p>
  )
}

function AccountForm({ busy, failure, onRead, back }: { busy: boolean; failure: Failure | null; onRead: (platform: GamePlatform, username: string) => void; back: ReactNode }) {
  const g = useI18n().t.repertoire.games
  const account = useMistakeAccount()
  // The site ticked now; until one is, the one of the account last looked up.
  const [ticked, setTicked] = useState<GamePlatform | null>(null)
  const platform = ticked ?? account?.platform ?? 'lichess'

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onRead(platform, String(new FormData(event.currentTarget).get('usuario') ?? '').trim())
  }

  return (
    // The saved account arrives after the first paint: the key remounts the form with it.
    <form key={account ? `${account.platform}:${account.username}` : 'new'} onSubmit={onSubmit} className="flex flex-col gap-2.5">
      <p className="text-[18px] leading-snug">{g.detail}</p>
      <TickedChoice label={g.where} value={platform} onChoose={setTicked} disabled={busy} options={PLATFORMS.map((value) => ({ value, label: PLATFORM_LABEL[value] }))} />
      <label htmlFor="usuario-partidas" className="text-[16px] text-ink-600">
        {g.username}
      </label>
      <input
        id="usuario-partidas"
        name="usuario"
        required
        disabled={busy}
        defaultValue={account?.username ?? ''}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        pattern="[A-Za-z0-9_\-]{2,30}"
        title={g.usernameRule}
        className="h-12 w-full max-w-[420px] rounded-[6px] bg-paper px-3.5 text-[17px] text-ink-900 shadow-[inset_0_0_0_1px_var(--color-border-strong)] focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-act)]"
      />
      {failure && (
        <Problem>
          {failure.reason === 'not-found'
            ? format(g.failed.notFound, { platform: PLATFORM_LABEL[failure.platform] })
            : failure.reason === 'no-games'
              ? g.failed.noGames
              : failure.reason === 'busy'
                ? failure.retryAfter
                  ? format(g.failed.busyIn, { seconds: failure.retryAfter })
                  : g.failed.busy
                : g.failed.error}
        </Problem>
      )}
      <div className="flex flex-col gap-x-4.5 pt-1 lg:flex-row lg:items-center">
        <button type="submit" disabled={busy} className={buttonClasses({ size: 'lg' })}>
          {busy ? g.reading : g.read}
        </button>
        {back}
      </div>
    </form>
  )
}

function BandForm({ suggested, unsure, busy, onChoose, back }: { suggested: RatingBand | null; unsure: boolean; busy: boolean; onChoose: (band: RatingBand) => void; back: ReactNode }) {
  const { t } = useI18n()
  const { band: b, games: g } = t.repertoire
  const [band, setBand] = useState(suggested)
  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-[18px] leading-snug">{suggested === null ? g.band.pick : unsure ? g.band.unsure : g.band.ask}</p>
      <TickedChoice
        label={b.label}
        value={band}
        onChoose={setBand}
        disabled={busy}
        className="grid gap-y-1"
        options={RATING_BANDS.map((value) => {
          const there = chesscomText(b, value)
          return {
            value,
            label: (
              <span className="block py-1.5 leading-snug">
                Lichess {b.names[value]}
                {there && <span className="block text-[16px] font-normal text-ink-600">Chess.com {there}</span>}
              </span>
            ),
          }
        })}
      />
      <div className="flex flex-col gap-x-4.5 pt-1 lg:flex-row lg:items-center">
        <button type="button" disabled={!band || busy} onClick={() => band && onChoose(band)} className={buttonClasses({ size: 'lg' })}>
          {band ? g.band.use : g.band.choose}
        </button>
        {back}
      </div>
    </div>
  )
}

export function MoveToConfirm({ step: { moves, at }, busy, error, onKeep, onSkip }: { step: { moves: RepertoireGames['moves']; at: number }; busy: boolean; error: string | null; onKeep: () => void; onSkip: () => void }) {
  const { t, locale } = useI18n()
  const { games: g, keep, own } = t.repertoire
  const move = moves[at]
  const { color, line, san } = move
  const board = useMemo(() => boardAfter([...line, san]), [line, san])
  const { verdict, text } = judgeOwnMove(own, locale, san, move)
  // The green button is for a move somebody checked: the others are kept, not recommended.
  const sound = verdict === 'sound'
  const title = repeatedText(t.repertoire, locale, move)
  return (
    <div className="flex flex-1 flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(0,min(49%,calc(100dvh-112px-var(--above,0px))))_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-[30px]">
      <div className="lg:col-start-2">
        <Title>{title}</Title>
      </div>
      <BoardFigure board={board} side={color} label={title} className="max-lg:[--list:120px] lg:col-start-1 lg:row-span-2 lg:row-start-1" />
      <div className="flex flex-col gap-2.5 lg:col-start-2">
        <p className="text-[18px] leading-snug text-ink-600">{format(g.moves.times, { times: move.times, met: move.met })}</p>
        <p className={cn('text-[18px] leading-snug', verdict === 'costly' && 'text-ribbon-ink')}>{text}</p>
        {error && <Problem>{error}</Problem>}
        <div className="flex flex-col gap-x-4.5 pt-1 lg:flex-row lg:flex-wrap lg:items-center">
          <button type="button" disabled={busy} onClick={onKeep} className={buttonClasses({ variant: sound ? 'primary' : 'secondary', size: 'lg' })}>
            {format(sound ? g.moves.keep : keep.anyway, { move: numbered(line.length, san, locale) })}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className="link-pen min-h-11 cursor-pointer self-center text-[16px]">
            {g.moves.skip}
          </button>
        </div>
        <p className="text-[16px] text-ink-600 max-lg:text-center">{format(g.moves.count, { at: at + 1, total: moves.length })}</p>
      </div>
    </div>
  )
}
