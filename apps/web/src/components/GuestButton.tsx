'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { guestAction } from '@/app/actions/auth.actions';
import { buttonClasses } from '@/components/ui';
import type { ButtonSize, ButtonVariant } from '@/components/ui';
import { cn } from '@/lib/cn';

// The bare "enter as a guest" button with its error line, for places that bring their own layout
// (the landing page hero).
export function GuestEntryButton({
  label = 'Entrar como visitante',
  size,
  variant = 'secondary',
  next,
  className,
}: {
  label?: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  // Where to land after entering; the catalog when absent.
  next?: string;
  className?: string;
}) {
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const enterAsGuest = () => {
    setError('');
    startTransition(async () => {
      const result = await guestAction(next);
      if (result?.error) setError(result.error);
    });
  };

  return (
    <div className={cn('flex flex-col', className)}>
      <button
        type="button"
        onClick={enterAsGuest}
        disabled={isPending}
        className={buttonClasses({ variant, size })}
      >
        {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : label}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-center text-[12px] text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

// Lets someone arriving from a shared link try the app before deciding to sign up.
export default function GuestButton({ next }: { next?: string }) {
  return (
    <div>
      <div className="flex items-center gap-3 my-5 text-[12px] text-ink-400" aria-hidden>
        <span className="h-px flex-1 bg-border-subtle" />
        ou
        <span className="h-px flex-1 bg-border-subtle" />
      </div>
      <GuestEntryButton next={next} />
      <p className="mt-2 text-center text-[12px] text-ink-400">
        Entra na hora, sem e-mail. O progresso fica só neste navegador.
      </p>
    </div>
  );
}
