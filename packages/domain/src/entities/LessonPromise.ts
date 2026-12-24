// What the student will be able to do after the lesson, in one sentence, shown before the first move.
export const LESSON_PROMISE_MAX_LENGTH = 90

// From the lesson's file. Undefined when the file does not say (what is stored stays) and null when
// it says there is none. Longer than the limit is refused: cut by the screen, it would promise half.
export function readLessonPromise(raw: string | undefined): string | null | undefined {
  if (raw === undefined) return undefined
  const promise = raw.trim()
  if (promise.length > LESSON_PROMISE_MAX_LENGTH) {
    throw new Error(`A promessa da lição tem ${promise.length} letras (o limite é ${LESSON_PROMISE_MAX_LENGTH}): "${promise}"`)
  }
  return promise || null
}
