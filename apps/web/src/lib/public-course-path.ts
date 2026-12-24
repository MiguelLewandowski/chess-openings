const COURSE_PAGE = /^\/openings\/([^/]+)\/?$/

// Without a session, a course's address shows its public page (app/livro): same address, no
// redirect, so a link sent to anyone opens on the book. With one, the student's notebook (null).
export function publicCoursePath(pathname: string, signedIn: boolean): string | null {
  const slug = COURSE_PAGE.exec(pathname)?.[1]
  return !signedIn && slug ? `/livro/${slug}` : null
}
