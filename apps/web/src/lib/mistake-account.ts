import { useSyncExternalStore } from 'react'
import type { GamePlatform } from '@chess-openings/domain'

// The account the student last looked up, kept in this browser only, so "find my mistakes" is one
// click the next time. The server never stores it.
export interface MistakeAccount {
  platform: GamePlatform
  username: string
}

const STORAGE_KEY = 'chess-openings:mistakes-account'
const CHANGE_EVENT = 'chess-openings:mistakes-account-change'
const USERNAME = /^[A-Za-z0-9_-]{2,30}$/

export function parseMistakeAccount(value: string | null): MistakeAccount | null {
  if (!value) return null
  const [platform, username] = value.split(':')
  if ((platform !== 'lichess' && platform !== 'chesscom') || !username || !USERNAME.test(username)) return null
  return { platform, username }
}

// The raw text is the snapshot (a string compares by value, so React does not loop).
function read(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('storage', onChange)
  window.addEventListener(CHANGE_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(CHANGE_EVENT, onChange)
  }
}

export function saveMistakeAccount({ platform, username }: MistakeAccount): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, `${platform}:${username}`)
  } catch {
    // Private mode: the student types it again next time.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function useMistakeAccount(): MistakeAccount | null {
  return parseMistakeAccount(useSyncExternalStore(subscribe, read, () => null))
}
