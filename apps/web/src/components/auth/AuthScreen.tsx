import Link from 'next/link';
import { BrandLogo } from '@/components/ui';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';

// The frame shared by log in, sign up and the two password pages: logo, language and one card.
export function AuthScreen({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen bg-surface-app flex flex-col items-center justify-center px-4 pt-14 pb-8 sm:p-6">
      <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
        <LanguageSwitcher />
      </div>
      <Link href="/" className="mb-8 flex items-center gap-2.5 no-underline hover:no-underline">
        <BrandLogo className="h-10" />
      </Link>

      <main className="bg-surface-card border border-border-default rounded-[16px] p-6 sm:p-8 max-w-md w-full shadow-lg">
        <h1 className="font-display font-semibold text-[30px] sm:text-[32px] text-ink-900 mb-1">{title}</h1>
        <p className="text-ink-600 text-[15px] mb-7">{lead}</p>
        {children}
      </main>
    </div>
  );
}

// The red line above a form, read out by screen readers as soon as it appears.
export function FormError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div role="alert" className="bg-danger-soft border border-danger/20 text-danger text-[13px] font-medium p-3.5 rounded-[8px] mb-5">
      {message}
    </div>
  );
}

// A neutral note above a form (guest progress coming along, password changed).
export function FormNote({ children }: { children: React.ReactNode }) {
  return <p className="bg-accent-soft text-accent text-[14px] font-medium p-3.5 rounded-[8px] mb-5">{children}</p>;
}

export const submitClasses =
  'w-full mt-2 h-10 flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-on-accent rounded-[8px] text-[14px] font-semibold transition-[background-color,box-shadow,transform] duration-150 ease-(--ease-out) motion-safe:active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed';
