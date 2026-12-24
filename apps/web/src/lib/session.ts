import { SignJWT, decodeJwt, jwtVerify, type JWTPayload } from 'jose';
import { cookies } from 'next/headers';

// Resolved per call, never at module load: `next build` imports this file without a
// populated environment, so throwing at the top level would break the build instead of the
// misconfigured deploy. In production a missing secret is fatal — falling back to a literal
// published in the repository would make every session cookie forgeable.
function getKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Missing required environment variable SESSION_SECRET. ' +
          'It must match the value used by the API.',
      );
    }
    return new TextEncoder().encode('chess-dev-secret');
  }

  return new TextEncoder().encode(secret);
}

export interface SessionPayload {
  userId: string;
  email: string;
  name?: string | null;
  role: string;
  styleArchetype?: string | null;
  apiToken: string;
}

export const SESSION_COOKIE = 'session';
const DEFAULT_LIFE_S = 7 * 24 * 60 * 60;

export interface TokenLife {
  // Seconds since the epoch, as in the token.
  issuedAt: number;
  expiresAt: number;
}

// The API decides how long a session lasts (a guest's is longer: there is no password to come
// back with), and the cookie follows its token. Read, not verified: the API verifies it.
export function tokenLife(apiToken: string, now: Date = new Date()): TokenLife {
  const seconds = Math.floor(now.getTime() / 1000);
  let claims: JWTPayload = {};
  try {
    claims = decodeJwt(apiToken);
  } catch {
    // Not a JWT: the default life below.
  }
  const issuedAt = claims.iat ?? seconds;
  return { issuedAt, expiresAt: claims.exp ?? issuedAt + DEFAULT_LIFE_S };
}

export async function encrypt(payload: SessionPayload) {
  return await new SignJWT(payload as unknown as JWTPayload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(tokenLife(payload.apiToken).expiresAt)
    .sign(getKey());
}

export async function decrypt(input: string): Promise<SessionPayload> {
  const { payload } = await jwtVerify(input, getKey(), {
    algorithms: ['HS256'],
  });
  return payload as unknown as SessionPayload;
}

export async function sessionCookie(payload: SessionPayload) {
  return {
    name: SESSION_COOKIE,
    value: await encrypt(payload),
    expires: new Date(tokenLife(payload.apiToken).expiresAt * 1000),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

export async function createSession(payload: SessionPayload) {
  const cookieStore = await cookies();
  const { name, value, ...options } = await sessionCookie(payload);
  cookieStore.set(name, value, options);
}

export async function getSession() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE)?.value;
  if (!session) return null;
  
  try {
    return await decrypt(session);
  } catch {
    return null;
  }
}

export async function logout() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}
