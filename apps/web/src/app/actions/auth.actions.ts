'use server';

import { isStyleArchetype } from '@chess-openings/domain';

import { createSession, getSession, logout } from '@/lib/session';
import { apiClient, type AuthResponse } from '@/lib/api-client';
import { apiErrorStatus } from '@/lib/sparring';
import { redirect } from 'next/navigation';
import { safeNextPath } from '@/lib/safe-next-path';
import { getI18n } from '@/i18n/server';
import type { Messages } from '@/i18n/messages';
import { guestTokenOf } from '@/lib/account';
import { sessionOf } from '@/lib/session-of';
import { trailLessonPath } from '@/lib/trail';
import { MIN_PASSWORD_LENGTH } from '@chess-openings/domain';

// The API that did not answer in time reads the same as no connection at all.
function failureText(error: unknown, t: Messages, refused: string): string {
  return apiErrorStatus(error) === null ? t.errors.noAnswer : refused;
}

async function startSession(auth: AuthResponse) {
  await createSession(sessionOf(auth));
}

// How a guest's first page opens, and what they bring from before the session.
export interface GuestEntry {
  // The landing's "start from zero": the lesson opens as a trail step.
  trail?: boolean;
  // The style quiz's result, taken without a session, kept in the new guest's profile.
  archetype?: string;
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
    return { error: failureText(error, t, t.auth.errors.registerFailed) };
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
    return { error: failureText(error, t, t.auth.errors.loginFailed) };
  }

  redirect(safeNextPath(formData.get('next'), '/painel'));
}

// `next` brings the visitor back to what they clicked (e.g. a course recommended by the
// diagnosis) instead of the catalog.
export async function guestAction(next?: string, { trail = false, archetype }: GuestEntry = {}) {
  const { t } = await getI18n();
  try {
    const auth = await apiClient.auth.guest();
    if (archetype && isStyleArchetype(archetype)) {
      // The style card is a bonus: a failure here must not close the door.
      const user = await apiClient.auth.updateProfile(archetype, auth.token).catch(() => auth.user);
      await startSession({ ...auth, user });
    } else {
      await startSession(auth);
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 429')) {
      return { error: t.auth.errors.tooManyGuests };
    }
    console.error('Guest error:', error);
    return { error: failureText(error, t, t.auth.errors.guestFailed) };
  }

  const destination = safeNextPath(next, '/painel');
  redirect(trail ? trailLessonPath(destination) : destination);
}

// Same answer whatever the e-mail: the page never says whether an account exists.
export async function forgotPasswordAction(formData: FormData): Promise<{ sent: true } | { error: string }> {
  const email = String(formData.get('email') ?? '').trim();
  const { t, locale } = await getI18n();
  if (!email) return { error: t.auth.validation.email };

  try {
    await apiClient.auth.forgotPassword(email, locale);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 429')) {
      return { error: t.auth.forgot.tooMany };
    }
    if (error instanceof Error && error.message.startsWith('API error 400')) {
      return { error: t.auth.validation.email };
    }
    console.error('Forgot password error:', error);
    return { error: failureText(error, t, t.auth.forgot.failed) };
  }
  return { sent: true };
}

export async function resetPasswordAction(formData: FormData): Promise<{ error: string; invalidLink?: boolean } | undefined> {
  const token = String(formData.get('token') ?? '');
  const password = String(formData.get('password') ?? '');
  const confirm = String(formData.get('confirm') ?? '');
  const { t } = await getI18n();

  if (password.length < MIN_PASSWORD_LENGTH) return { error: t.auth.validation.passwordShort };
  if (password !== confirm) return { error: t.auth.validation.passwordMismatch };

  try {
    await apiClient.auth.resetPassword(token, password);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('API error 400')) {
      return { error: t.auth.reset.invalidLink, invalidLink: true };
    }
    if (error instanceof Error && error.message.startsWith('API error 429')) {
      return { error: t.auth.forgot.tooMany };
    }
    console.error('Reset password error:', error);
    return { error: failureText(error, t, t.auth.reset.failed) };
  }

  // Every session of the account died with the old password, this browser's included.
  await logout();
  redirect('/login?senha=redefinida');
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
