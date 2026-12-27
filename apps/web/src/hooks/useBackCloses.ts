import { useEffect, useRef } from 'react'

// While something is open over the page, the browser's back closes it instead of leaving the page.
export function useBackCloses(open: boolean, close: () => void) {
  const latest = useRef(close)
  useEffect(() => {
    latest.current = close
  })
  useEffect(() => {
    if (!open) return
    // The router's own state goes along, or it would load the page again on the way back.
    window.history.pushState({ ...window.history.state, overPage: true }, '')
    const onPop = () => latest.current()
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      // Closed by the page itself: the entry it had added goes too.
      if (window.history.state?.overPage) window.history.back()
    }
  }, [open])
}
