// Something the page can do without at first (the glossary, the sounds, the moves in words), in a
// file of its own that comes after the page.
export interface Late<T> {
  // Null until it arrives.
  current: () => T | null
  // Never rejects: null when the file does not come, and the next one to need it asks again.
  load: () => Promise<T | null>
  // For useSyncExternalStore: tells when it arrives.
  subscribe: (listener: () => void) => () => void
}

export function late<T>(fetch: () => Promise<T>): Late<T> {
  let value: T | null = null
  let onTheWay: Promise<T | null> | null = null
  const listeners = new Set<() => void>()
  return {
    current: () => value,
    load() {
      onTheWay ??= fetch().then(
        (arrived) => {
          value = arrived
          listeners.forEach((listener) => listener())
          return arrived
        },
        () => (onTheWay = null),
      )
      return onTheWay
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
