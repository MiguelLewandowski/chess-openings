const COURSE_PAGE = /^\/openings\/([^/]+)\/?$/
const REPERTOIRE_PAGE = /^\/repertorio\/?$/

// Without a session, some of the student's addresses show a public page: a course its book
// (app/livro), the repertoire itself (app/repertorio/visita). Same address, no redirect, so a link
// sent to anyone opens. With one, the student's own page (null).
export function publicPagePath(pathname: string, signedIn: boolean): string | null {
  if (signedIn) return null
  if (REPERTOIRE_PAGE.test(pathname)) return '/repertorio/visita'
  const slug = COURSE_PAGE.exec(pathname)?.[1]
  return slug ? `/livro/${slug}` : null
}
