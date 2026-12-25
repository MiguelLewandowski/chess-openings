import { useSyncExternalStore } from 'react'
import { WARNING_CHOICES, type WarningChoice } from '@chess-openings/domain'

// What the browser keeps about the warnings of a game (see GameWarnings): the student's setting,
// and how many games they won without being told of a stalemate.

export const DEFAULT_WARNINGS: WarningChoice = 'bento'

const CHOICE_KEY = 'chess-openings:game-warnings'
const WINS_KEY = 'chess-openings:wins-without-stalemate'
const CHANGE_EVENT = 'chess-openings:game-warnings-change'

export function parseWarningChoice(value: string | null): WarningChoice {
  return WARNING_CHOICES.find((choice) => choice === value) ?? DEFAULT_WARNINGS
}

// Used when storage is blocked: it holds until the page is reloaded.
const unsaved = new Map<string, string>()

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return unsaved.get(key) ?? null
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    unsaved.set(key, value)
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === CHOICE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function setWarningChoice(choice: WarningChoice): void {
  write(CHOICE_KEY, choice)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useWarningChoice(): WarningChoice {
  return useSyncExternalStore(subscribe, () => parseWarningChoice(read(CHOICE_KEY)), () => DEFAULT_WARNINGS)
}

export const winsWithoutStalemate = (): number => Number(read(WINS_KEY)) || 0

export const countWinWithoutStalemate = (): void => write(WINS_KEY, String(winsWithoutStalemate() + 1))
