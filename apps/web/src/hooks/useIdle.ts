import { useEffect, useState } from 'react'

// Whether nothing has changed for `ms`: `key` names what is on screen, null while nothing is awaited.
export function useIdle(key: string | null, ms: number): boolean {
  const [idleAt, setIdleAt] = useState<string | null>(null)
  useEffect(() => {
    if (key === null) return
    const timer = setTimeout(() => setIdleAt(key), ms)
    return () => clearTimeout(timer)
  }, [key, ms])
  return key !== null && idleAt === key
}
