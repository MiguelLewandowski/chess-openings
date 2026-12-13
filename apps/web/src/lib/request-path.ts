// Set by `proxy.ts` on every page request: a layout cannot read the URL it renders for, and the
// app layout needs it to send a visitor without a session to login and back. Without the language
// prefix (/en, /es): the language travels in the cookie.
export const PATHNAME_HEADER = 'x-pathname'
