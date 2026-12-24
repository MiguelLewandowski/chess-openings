import type { AuthResponse } from './api-client'
import { createSession } from './session'

export async function startSession({ token, user }: AuthResponse): Promise<void> {
  await createSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    styleArchetype: user.styleArchetype,
    apiToken: token,
  })
}
