'use server';

import { isStyleArchetype } from '@chess-openings/domain';

import { createSession, getSession, logout } from '@/lib/session';
import { apiClient, type AuthResponse } from '@/lib/api-client';
import { redirect } from 'next/navigation';
import { safeNextPath } from '@/lib/safe-next-path';
import { getI18n } from '@/i18n/server';
import { guestTokenOf } from '@/lib/account';

async function startSession({ token, user }: AuthResponse) {
  await createSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    styleArchetype: user.styleArchetype,
    apiToken: token,
  });
}

export async function registerAction(formData: FormData) {
  const name = formData.get('name') as string;
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  const { t } = await getI18n();

  if (!email || !password || !name) {
    return { error: t.auth.errors.fillAll };
  }

  try {
    // From a guest session the guest itself becomes the account, progress and all.
    const auth = await apiClient.auth.register(email, password, name, guestTokenOf(await getSession()));
    await startSession(auth);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 409')) {
      return { error: t.auth.errors.emailTaken };
    }
    console.error('Register error:', error);
    return { error: t.auth.errors.registerFailed };
  }

  // Back to what the visitor was doing (e.g. redeeming a course code), if it came along.
  redirect(safeNextPath(formData.get('next'), '/painel'));
}

export async function loginAction(formData: FormData) {
  const email = formData.get('email') as string;
  const password = formData.get('password') as string;
  const { t } = await getI18n();

  if (!email || !password) {
    return { error: t.auth.errors.emailAndPassword };
  }

  try {
    // From a guest session the guest's progress is folded into the account.
    const auth = await apiClient.auth.login(email, password, guestTokenOf(await getSession()));
    await startSession(auth);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 401')) {
      return { error: t.auth.errors.invalidCredentials };
    }
    console.error('Login error:', error);
    return { error: t.auth.errors.loginFailed };
  }

  redirect(safeNextPath(formData.get('next'), '/painel'));
}

// `next` brings the visitor back to what they clicked (e.g. a course recommended by the
// diagnosis) instead of the catalog.
export async function guestAction(next?: string) {
  const { t } = await getI18n();
  try {
    await startSession(await apiClient.auth.guest());
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 429')) {
      return { error: t.auth.errors.tooManyGuests };
    }
    console.error('Guest error:', error);
    return { error: t.auth.errors.guestFailed };
  }

  redirect(safeNextPath(next, '/painel'));
}

export async function logoutAction() {
  await logout();
  redirect('/login');
}

export async function saveUserArchetype(archetype: string) {
  const session = await getSession();
  if (!session) {
    return { success: false, error: 'User not logged in' };
  }

  if (!isStyleArchetype(archetype)) {
    return { success: false, error: 'Unknown archetype' };
  }

  try {
    await apiClient.auth.updateProfile(archetype, session.apiToken);
    await createSession({ ...session, styleArchetype: archetype });
    return { success: true };
  } catch (error) {
    console.error('Failed to save archetype:', error);
    return { success: false, error: 'Failed to save archetype' };
  }
}
