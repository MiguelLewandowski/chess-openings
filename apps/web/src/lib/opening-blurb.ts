// The importer stores this when a study has no description of its own; it is not copy for students.
const PLACEHOLDER = /^auto-imported$/i
const MAX_LISTED = 3

// The line under an opening's name in the catalog: its own description, or else which replies
// its lessons cover ("Linhas contra 2.d4 e 2.Cf3."). Null when there is nothing to say.
export function openingBlurb(description: string | null, lessons: { branch: string | null }[]): string | null {
  const text = description?.trim()
  if (text && !PLACEHOLDER.test(text)) return text

  const branches = [...new Set(lessons.map((lesson) => lesson.branch).filter((b): b is string => Boolean(b)))]
  if (branches.length === 0) return null

  const listed = branches.slice(0, MAX_LISTED)
  const rest = branches.length - listed.length
  const items = rest > 0 ? [...listed, `mais ${rest}`] : listed
  const list = items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`
  return `Linhas contra ${list}.`
}
