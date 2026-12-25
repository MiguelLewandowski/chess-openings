import { unstable_rethrow } from 'next/navigation'

// A Server Action is a request: with no connection, or a deploy in between, its promise rejects and
// the button that waits for it would spin for good. `failure` is the answer in that case. A redirect
// asked by the action also arrives as a rejection, and that one is Next's to follow.
export async function answerOr<T, F>(action: Promise<T>, failure: F): Promise<T | F> {
  try {
    return await action
  } catch (error) {
    unstable_rethrow(error)
    return failure
  }
}

// Longer than any refusal takes, shorter than the API client's deadline.
const REFUSED_WITHIN_MS = 5_000

// An answer sent once more after a second: it covers a clock a little off and a blink of the
// connection. Only after a quick failure: past that the API is silent, and a second try would
// double the wait. The same attempt id goes in both, so it is never paid twice.
export async function sendTwice<T>(send: () => Promise<T>): Promise<T> {
  const startedAt = Date.now()
  try {
    return await send()
  } catch (error) {
    if (Date.now() - startedAt > REFUSED_WITHIN_MS) throw error
    await new Promise((resolve) => setTimeout(resolve, 1000))
    return send()
  }
}
