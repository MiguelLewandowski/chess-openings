'use client';

import { useState, useTransition } from 'react';
import { Loader2 } from 'lucide-react';
import { guestAction } from '@/app/actions/auth.actions';
import { buttonClasses } from '@/components/ui';

// Lets someone arriving from a shared link try the app before deciding to sign up.
export default function GuestButton() {
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const enterAsGuest = () => {
    setError('');
    startTransition(async () => {
      const result = await guestAction();
      if (result?.error) setError(result.error);
    });
  };

  return (
    <div>
      <div className="flex items-center gap-3 my-5 text-[12px] text-ink-400" aria-hidden>
        <span className="h-px flex-1 bg-border-subtle" />
        ou
        <span className="h-px flex-1 bg-border-subtle" />
      </div>
      <button
        type="button"
        onClick={enterAsGuest}
        disabled={isPending}
        className={buttonClasses({ variant: 'secondary', className: 'w-full' })}
      >
        {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Experimentar sem cadastro'}
      </button>
      <p className="mt-2 text-center text-[12px] text-ink-400">
        Entra na hora, sem e-mail. O progresso fica só neste navegador.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-center text-[12px] text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
