import { useSyncExternalStore } from 'react'

// Whether the "Jogar pelo teclado" panel is open. Closed by default: most students play with the
// mouse or a finger and the panel would only crowd the page. Whoever opens it keeps it open for
// the rest of the visit (sessionStorage), lesson after lesson.

const STORAGE_KEY = 'chess-openings:keyboard-move-open'
// sessionStorage fires no event in its own tab; this one tells the components of this tab.
const CHANGE_EVENT = 'chess-openings:keyboard-move-change'

interface SessionStore {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
}

// Used when storage is blocked: the choice holds until reload.
let unsaved: boolean | null = null

export function parseKeyboardMoveOpen(value: string | null): boolean {
  return value === '1'
}

export function readKeyboardMoveOpen(storage: SessionStore): boolean {
  try {
    return parseKeyboardMoveOpen(storage.getItem(STORAGE_KEY))
  } catch {
    return unsaved ?? false
  }
}

export function saveKeyboardMoveOpen(storage: SessionStore, open: boolean): void {
  try {
    storage.setItem(STORAGE_KEY, open ? '1' : '0')
  } catch {
    unsaved = open
  }
}

// Reaching `window.sessionStorage` itself throws when storage is blocked, so it is read inside
// the calls, where the try above catches it.
const sessionStore: SessionStore = {
  getItem: (key) => window.sessionStorage.getItem(key),
  setItem: (key, value) => window.sessionStorage.setItem(key, value),
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => window.removeEventListener(CHANGE_EVENT, onChange)
}

export function setKeyboardMoveOpen(open: boolean): void {
  saveKeyboardMoveOpen(sessionStore, open)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useKeyboardMoveOpen(): boolean {
  return useSyncExternalStore(subscribe, () => readKeyboardMoveOpen(sessionStore), () => false)
}
