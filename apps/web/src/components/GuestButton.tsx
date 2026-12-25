'use client';

import { useState, useTransition, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { guestAction } from '@/app/actions/auth.actions';
import { buttonClasses } from '@/components/ui';
import type { ButtonSize, ButtonVariant } from '@/components/ui';
import { LegalNote } from '@/components/legal/LegalNote';
import { cn } from '@/lib/cn';
import { useI18n } from '@/i18n/client';
import { answerOr } from '@/lib/server-action';

// The bare "enter as a guest" button with its error line, for places that bring their own layout
// (the landing page hero).
export function GuestEntryButton({
  label,
  size,
  variant = 'secondary',
  next,
  trail = false,
  archetype,
  className,
  buttonClassName,
}: {
  // The plain "enter as a guest" of the interface language when absent.
  label?: ReactNode;
  size?: ButtonSize;
  variant?: ButtonVariant;
  // Where to land after entering; the catalog when absent.
  next?: string;
  // Opens `next` (the first lesson) as the first step of the beginner trail (see lib/trail).
  trail?: boolean;
  // The style quiz's result, kept in the new guest's profile.
  archetype?: string;
  className?: string;
  // Extra classes for the button itself (className styles the wrapper).
  buttonClassName?: string;
}) {
  const { t } = useI18n();
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const enterAsGuest = () => {
    setError('');
    startTransition(async () => {
      const result = await answerOr(guestAction(next, { trail, archetype }), { error: t.errors.noAnswer });
      if (result?.error) setError(result.error);
    });
  };

  return (
    <div className={cn('flex flex-col', className)}>
      <button
        type="button"
        onClick={enterAsGuest}
        disabled={isPending}
        className={buttonClasses({ variant, size, className: buttonClassName })}
      >
        {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (label ?? t.auth.guest.enter)}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-caption text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

// Lets someone arriving from a shared link try the app before deciding to sign up. It is the other
// way in, so it stays quieter than the button of the form above it.
// `legal` is off where the form above already says what one accepts.
export default function GuestButton({ next, legal = true }: { next?: string; legal?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="mt-3">
      {legal && <LegalNote />}
      <GuestEntryButton next={next} variant="ghost" buttonClassName="w-full underline decoration-1 underline-offset-4" />
      <p className="text-center text-caption text-ink-500">
        {t.auth.guest.note}
      </p>
    </div>
  );
}
