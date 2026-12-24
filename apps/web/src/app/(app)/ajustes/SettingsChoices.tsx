'use client'

import { useId, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { setStudyRemindersAction } from '@/app/actions/reminders.actions'
import { startPomodoro } from '@/components/habit/Pomodoro'
import { CheckBox } from '@/components/notebook'
import { cn } from '@/lib/cn'
import { setNotationStyle, useNotationStyle, type NotationStyle } from '@/lib/notation-preference'
import { POMODORO_PRESETS, savePomodoroSettings, usePomodoroSettings, usePomodoroState } from '@/lib/pomodoro-store'
import { setSoundOn, sounds, useSoundOn } from '@/lib/sound'
import { THEMES, readTheme, setTheme, subscribeTheme, type ThemePreference } from '@/lib/theme-preference'
import { useI18n } from '@/i18n/client'
import { format, formatNumber, plural } from '@/i18n/format'
import { LOCALES, LOCALE_NAME, type Locale } from '@/i18n/locales'
import { switchLocalePath } from '@/i18n/negotiate'

interface Option<V extends string> {
  value: V
  label: ReactNode
  lang?: string
}

// One setting as a line of a form filled in by hand: the name, its choices with the tick on the
// one that holds, and a note under them when there is something to know.
function Setting<V extends string>({
  name,
  options,
  value,
  onChoose,
  disabled = false,
  children,
}: {
  name: string
  options: Option<V>[]
  value: V
  onChoose: (value: V) => void
  disabled?: boolean
  children?: ReactNode
}) {
  const id = useId()
  return (
    <div className="grid gap-x-8 sm:grid-cols-[132px_minmax(0,1fr)]">
      <p id={id} className="font-display text-[20px] font-semibold leading-9 text-ink-900">{name}</p>
      <div className="min-w-0">
        <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-x-7">
          {options.map((option) => {
            const chosen = option.value === value
            return (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2.5 rounded-[4px] text-body leading-9 text-ink-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--focus)"
              >
                <input type="radio" name={id} value={option.value} checked={chosen} disabled={disabled} onChange={() => onChoose(option.value)} className="sr-only" />
                <CheckBox done={chosen} />
                <span lang={option.lang} className={cn(chosen && 'font-semibold')}>{option.label}</span>
              </label>
            )
          })}
        </div>
        {children}
      </div>
    </div>
  )
}

const NOTE = 'text-pretty text-body leading-9 text-ink-600'

export function SettingsChoices({ theme: savedTheme, pomodorosToday, reminders }: {
  // What the server read from the cookie, so the first paint has the tick in its place.
  theme: ThemePreference
  pomodorosToday: number
  // Null for a guest, who has no e-mail to write to.
  reminders: boolean | null
}) {
  const { t, locale } = useI18n()
  const pathname = usePathname()
  const notation = useNotationStyle()
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => savedTheme)
  const soundOn = useSoundOn()
  const focus = usePomodoroSettings()
  const timer = usePomodoroState()
  const s = t.settings
  const p = t.habit.pomodoro

  return (
    <div className="grid gap-y-9">
      <Setting<NotationStyle>
        name={s.notation}
        value={notation}
        onChoose={setNotationStyle}
        options={[
          { value: 'algebraic', label: <span className="moves">{s.notationSample}</span> },
          { value: 'words', label: s.notationWords },
        ]}
      />
      <Setting<Locale>
        name={t.common.language.label}
        value={locale}
        // A full load on purpose, like the menu's switcher: the root layout reads the language on
        // the server.
        onChoose={(next) => window.location.assign(switchLocalePath(pathname, next))}
        options={LOCALES.map((each) => ({ value: each, label: LOCALE_NAME[each], lang: each }))}
      >
        <p className={NOTE}>{s.languageHint}</p>
      </Setting>
      <Setting<ThemePreference>
        name={t.common.theme.label}
        value={theme}
        onChoose={setTheme}
        options={THEMES.map((each) => ({ value: each, label: t.common.theme.options[each] }))}
      />
      <Setting
        name={s.sound.label}
        value={soundOn ? 'on' : 'off'}
        onChoose={(next) => {
          setSoundOn(next === 'on')
          // Turning them on plays one: the student hears what they chose.
          if (next === 'on') sounds.correct(1)
        }}
        options={[
          { value: 'on', label: s.sound.on },
          { value: 'off', label: s.sound.off },
        ]}
      />
      <Setting
        name={p.title}
        value={String(focus.focusMinutes)}
        onChoose={(minutes) => {
          const preset = POMODORO_PRESETS.find((each) => String(each.focusMinutes) === minutes)
          if (preset) savePomodoroSettings(preset)
        }}
        options={POMODORO_PRESETS.map((preset) => ({
          value: String(preset.focusMinutes),
          label: format(p.presetLabel, { focus: preset.focusMinutes, pause: preset.breakMinutes }),
        }))}
      >
        <p className={NOTE}>
          {timer.phase === 'idle' && (
            <button type="button" onClick={() => startPomodoro(focus)} className="link-pen mr-3 cursor-pointer">
              {format(p.start, { minutes: formatNumber(locale, focus.focusMinutes) })}
            </button>
          )}
          {pomodorosToday > 0 && plural(locale, pomodorosToday, p.today)}
        </p>
      </Setting>
      {reminders !== null && <Reminders initial={reminders} />}
    </div>
  )
}

// The evening e-mail. Moves the tick at once and takes it back if the save fails.
function Reminders({ initial }: { initial: boolean }) {
  const { t: messages } = useI18n()
  const t = messages.reminders.profile
  const [enabled, setEnabled] = useState(initial)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const choose = (next: boolean) => {
    setEnabled(next)
    setFailed(false)
    startTransition(async () => {
      const saved = await setStudyRemindersAction(next).catch(() => null)
      setEnabled(saved ? saved.enabled : !next)
      setFailed(!saved)
    })
  }

  return (
    <Setting
      name={messages.settings.reminders}
      value={enabled ? 'on' : 'off'}
      onChoose={(next) => choose(next === 'on')}
      disabled={pending}
      options={[
        { value: 'on', label: t.on },
        { value: 'off', label: t.off },
      ]}
    >
      <p className={NOTE}>{t.hint}</p>
      {failed && <p role="alert" className="text-body leading-9 text-danger">{t.failed}</p>}
    </Setting>
  )
}
