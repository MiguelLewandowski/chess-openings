// The board's size the student chose with the handle at its corner, as on Chess.com and Lichess.
// One value for every screen with a board (lesson, review, puzzles, the game against the computer),
// in pixels; `null` is the automatic size, the largest that fits. The browser keeps it in
// localStorage; a cookie mirrors it so the server draws the board at that size on the first paint.
// The screens never trust the value blindly: their CSS takes min(saved, what fits now), so a
// smaller window shrinks the board without touching the saved choice.
// No React here: the server layout imports the cookie name, and the hook lives in BoardSizeScope.

export const BOARD_SIZE_COOKIE = 'board-size'
export const BOARD_SIZE_MIN = 280
// One press of an arrow on the handle.
export const BOARD_SIZE_STEP = 24
const BOARD_SIZE_CEILING = 4000
const STORAGE_KEY = 'chess-openings:board-size'
// The `storage` event only reaches other tabs; this one tells the components of this tab.
const CHANGE_EVENT = 'chess-openings:board-size-change'
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365

// The size between the minimum and what fits; on a window too small for the minimum, what fits.
export function clampBoardSize(size: number, max: number): number {
  if (max < BOARD_SIZE_MIN) return Math.round(max)
  return Math.round(Math.min(max, Math.max(BOARD_SIZE_MIN, size)))
}

export function parseBoardSize(value: string | null | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const size = Number(value)
  if (size > BOARD_SIZE_CEILING) return null
  return Math.max(BOARD_SIZE_MIN, size)
}

export function boardSizeCookieValue(size: number | null): string {
  if (size === null) return `${BOARD_SIZE_COOKIE}=; path=/; max-age=0; samesite=lax`
  return `${BOARD_SIZE_COOKIE}=${size}; path=/; max-age=${ONE_YEAR_IN_SECONDS}; samesite=lax`
}

// Dragging the corner: the board's side is the pointer's distance from the top-left corner, by
// the larger of the two directions, so a diagonal drag and a sideways one both work.
export function boardSizeFromPointer(corner: { left: number; top: number }, pointer: { x: number; y: number }): number {
  return Math.max(pointer.x - corner.left, pointer.y - corner.top)
}

// The keys of a slider (WAI-ARIA): arrows one step, Home the minimum, End the largest that fits.
export function boardSizeAfterKey(key: string, current: number, max: number): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return clampBoardSize(current + BOARD_SIZE_STEP, max)
    case 'ArrowLeft':
    case 'ArrowDown':
      return clampBoardSize(current - BOARD_SIZE_STEP, max)
    case 'PageUp':
      return clampBoardSize(current + BOARD_SIZE_STEP * 4, max)
    case 'PageDown':
      return clampBoardSize(current - BOARD_SIZE_STEP * 4, max)
    case 'Home':
      return clampBoardSize(BOARD_SIZE_MIN, max)
    case 'End':
      return clampBoardSize(max, max)
    default:
      return null
  }
}

// The CSS variable every board screen reads; without it the board takes its automatic size.
export function boardSizeStyle(size: number | null): Record<string, string> {
  return size === null ? {} : { '--board-pref': `${size}px` }
}

// While the handle is dragged the size lives here, so the board follows the pointer without
// writing the storage on every move. Also the fallback when storage is blocked (private mode).
let liveSize: number | null | undefined

export function readBoardSize(): number | null {
  if (liveSize !== undefined) return liveSize
  try {
    return parseBoardSize(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

export function subscribeBoardSize(onChange: () => void): () => void {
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

// `persist: false` while dragging; the drag's end saves the last size.
export function setBoardSize(size: number | null, { persist = true }: { persist?: boolean } = {}): void {
  liveSize = size
  if (persist) {
    try {
      if (size === null) window.localStorage.removeItem(STORAGE_KEY)
      else window.localStorage.setItem(STORAGE_KEY, String(size))
      liveSize = undefined
    } catch {
      // Storage blocked: the choice holds in `liveSize` until reload.
    }
    document.cookie = boardSizeCookieValue(size)
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}
