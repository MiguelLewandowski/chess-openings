'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { guestAction } from '@/app/actions/auth.actions';
import { buttonClasses } from '@/components/ui';
import type { ButtonSize, ButtonVariant } from '@/components/ui';
import { LegalNote } from '@/components/legal/LegalNote';
import { cn } from '@/lib/cn';
import { useI18n } from '@/i18n/client';

// The bare "enter as a guest" button with its error line, for places that bring their own layout
// (the landing page hero).
export function GuestEntryButton({
  label,
  size,
  variant = 'secondary',
  next,
  guided = false,
  trail = false,
  archetype,
  className,
  buttonClassName,
}: {
  // The plain "enter as a guest" of the interface language when absent.
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  // Where to land after entering; the catalog when absent.
  next?: string;
  // Opens `next` (a lesson) guided, as the first lesson of a first visit (see first-visit).
  guided?: boolean;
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
      const result = await guestAction(next, { guided, trail, archetype });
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

// Lets someone arriving from a shared link try the app before deciding to sign up.
// `legal` is off where the form above already says what one accepts.
export default function GuestButton({ next, legal = true }: { next?: string; legal?: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <div className="flex items-center gap-3 my-5 text-caption text-ink-400" aria-hidden>
        <span className="h-px flex-1 bg-border-default" />
        {t.auth.guest.or}
        <span className="h-px flex-1 bg-border-default" />
      </div>
      {legal && <LegalNote className="mb-3" />}
      <GuestEntryButton next={next} size="lg" buttonClassName="w-full" />
      <p className="mt-2 text-center text-caption text-ink-500">
        {t.auth.guest.note}
      </p>
    </div>
  );
}
