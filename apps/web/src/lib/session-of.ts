import type { AuthResponse } from './api-client'
import type { SessionPayload } from './session'

// What the web keeps of the API's answer to a sign-in.
export function sessionOf({ token, user }: AuthResponse): SessionPayload {
  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    styleArchetype: user.styleArchetype,
    apiToken: token,
  }
}
