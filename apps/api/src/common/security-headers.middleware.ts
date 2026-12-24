import type { NextFunction, Request, Response } from 'express'

// The API answers JSON to the web server; a browser only opens it for the docs. No other site may
// frame it, guess the type of an answer or learn the address it came from.
const HEADERS = {
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  // The hosting redirects http to https but does not send this. Browsers ignore it over http.
  'Strict-Transport-Security': 'max-age=31536000',
}

export function securityHeaders(_request: Request, response: Response, next: NextFunction): void {
  response.set(HEADERS)
  next()
}
