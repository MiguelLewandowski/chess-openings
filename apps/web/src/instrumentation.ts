import type { Instrumentation } from 'next'
import { routeOfFile } from '@/lib/app-routes'
import { reportUncaught } from '@/lib/report-error'

// A page, a route or an action that failed on this server.
export const onRequestError: Instrumentation.onRequestError = (error, request, context) =>
  reportUncaught(error, request.headers, { place: routeOfFile(context.routePath), action: context.routeType === 'action' })
