'use client';

import type { AccessCodeStatus } from '@chess-openings/domain';
import { GuestEntryButton } from '@/components/GuestButton';
import { FormError, FormNote } from '@/components/auth/FormParts';
import { LegalNote } from '@/components/legal/LegalNote';
import { useI18n } from '@/i18n/client';

export interface ArrivalEntryProps {
  next: string;
  // A course or lesson opened by link, by someone without a guest account yet.
  startNow: boolean;
  // What is known of the access code in the link; null when nothing is.
  codeStatus: AccessCodeStatus | 'invalid' | null;
}

// The top of the log in and sign up forms for whoever came from a link: the way straight into the
// course, or, with an access code, what will happen to it (told before asking for an account).
export function ArrivalEntry({ next, startNow, codeStatus }: ArrivalEntryProps) {
  const { t } = useI18n();
  const text = t.auth.arrival;

  if (next.startsWith('/resgatar')) {
    if (codeStatus === 'invalid') return <FormError message={t.access.errors.ACCESS_CODE_INVALID} />;
    return <FormNote>{codeStatus === 'used' ? text.codeUsed : codeStatus === 'expired' ? text.codeExpired : t.access.redeem.registerHint}</FormNote>;
  }
  if (!startNow) return null;

  return (
    <div>
      <LegalNote className="mb-3" />
      <GuestEntryButton label={text.start} variant="primary" size="lg" next={next} buttonClassName="w-full" />
      <p className="mt-2 text-center text-caption text-ink-500">{t.auth.guest.note}</p>
      <div className="my-2 flex items-center gap-3 text-caption text-ink-400" aria-hidden>
        <span className="h-px flex-1 bg-border-default" />
        {t.auth.guest.or}
        <span className="h-px flex-1 bg-border-default" />
      </div>
    </div>
  );
}
