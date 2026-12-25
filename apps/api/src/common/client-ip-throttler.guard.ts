import { timingSafeEqual } from 'crypto'
import { Injectable } from '@nestjs/common'
import { ThrottlerGuard } from '@nestjs/throttler'
import { getClientIpSecret } from './env'

// Every page of the web app calls the API from the same server, so `req.ip` is the web
// server's address and a per-IP limit would be shared by every visitor. The web server sends
// the visitor's IP in CLIENT_IP_HEADER together with the shared secret; without a matching
// secret the header is ignored, so nobody can pick their own bucket by sending it.
export const CLIENT_IP_HEADER = 'x-client-ip'
export const CLIENT_IP_SECRET_HEADER = 'x-client-ip-secret'

export interface TrackedRequest {
  ip?: string
  headers: Record<string, string | string[] | undefined>
}

export function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function trackerFor(req: TrackedRequest, secret: string): string {
  const fallback = req.ip ?? 'unknown'
  const given = req.headers[CLIENT_IP_SECRET_HEADER]
  const clientIp = req.headers[CLIENT_IP_HEADER]
  if (typeof given !== 'string' || typeof clientIp !== 'string' || !clientIp.trim()) return fallback
  return sameSecret(given, secret) ? clientIp.trim() : fallback
}

@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  private secret = ''

  async onModuleInit(): Promise<void> {
    // Read at boot: in production a missing secret stops the API from starting.
    this.secret = getClientIpSecret()
    await super.onModuleInit()
  }

  protected async getTracker(req: Record<string, unknown>): Promise<string> {
    return trackerFor(req as unknown as TrackedRequest, this.secret)
  }
}
