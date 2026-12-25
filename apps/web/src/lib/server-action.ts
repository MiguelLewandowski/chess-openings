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
