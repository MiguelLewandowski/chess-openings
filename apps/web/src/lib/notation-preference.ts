import type { Language } from '@chess-openings/domain'
import { useSyncExternalStore } from 'react'
import { toWords } from './notation-words'

// How the student reads moves: spelled out ("cavalo para f3") or in notation ("Cf3").
export type NotationStyle = 'words' | 'algebraic'

// Notation by default. Only a value the student saved by clicking the toggle
// overrides it, so whoever picked "Por extenso" keeps it.
export const DEFAULT_NOTATION: NotationStyle = 'algebraic'

const STORAGE_KEY = 'chess-openings:notation'
// The `storage` event only reaches other tabs; this one tells the components of this tab.
const CHANGE_EVENT = 'chess-openings:notation-change'

export function parseNotationStyle(value: string | null): NotationStyle {
  return value === 'algebraic' || value === 'words' ? value : DEFAULT_NOTATION
}

export function formatMoves(text: string, style: NotationStyle, language: Language): string {
  return style === 'words' ? toWords(text, language) : text
}

// Used when storage is blocked (private mode, disabled cookies): the choice holds until reload.
let unsavedStyle: NotationStyle | null = null

function readStoredStyle(): NotationStyle {
  try {
    return parseNotationStyle(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return unsavedStyle ?? DEFAULT_NOTATION
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function setNotationStyle(style: NotationStyle): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, style)
  } catch {
    unsavedStyle = style
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useNotationStyle(): NotationStyle {
  return useSyncExternalStore(subscribe, readStoredStyle, () => DEFAULT_NOTATION)
}
