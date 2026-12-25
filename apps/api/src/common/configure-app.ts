import { ValidationPipe } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { getWebOrigin } from './env'
import { ErrorInbox } from '../modules/app-error/error-inbox'
import { HttpExceptionFilter } from './filters/http-exception.filter'
import { securityHeaders } from './security-headers.middleware'

// The largest body the web sends is a batch of 120 mistakes found in the student's games, under
// 20 KB. The limit leaves room for that to grow and refuses anything far from it (413).
export const BODY_LIMIT = '64kb'

// The body of a sale notice is signed byte by byte: Nest keeps it as it arrived (req.rawBody).
export const APP_OPTIONS = { rawBody: true }

// Everything between the module and the open port. The e2e suite builds its app with this same
// function, so what the tests assert is what production serves.
export function configureApp(app: NestExpressApplication): void {
  // Behind Railway's proxy every request arrives from the same socket address. Without
  // this, the rate limiter would key all clients to one bucket and lock everyone out at
  // the same time.
  app.set('trust proxy', 1)
  app.disable('x-powered-by')

  // Before the body parsers: an answer refused there carries the headers too.
  app.use(securityHeaders)
  app.useBodyParser('json', { limit: BODY_LIMIT })
  app.useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: true })

  app.setGlobalPrefix('api')
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }))
  app.useGlobalFilters(new HttpExceptionFilter(app.get(ErrorInbox, { strict: false })))
  // The web calls the API from the server (Server Components and Actions), where CORS does not
  // apply. Restricting the origin costs nothing and closes the browser path.
  app.enableCors({ origin: getWebOrigin(), credentials: true })
}
