'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'className' | 'name' | 'autoComplete'>;

// A labelled form field. The label is tied to the input (clicking it focuses the field, a screen
// reader announces it) and the field's error is linked by aria-describedby, so it is read out
// when the field gets focus.
export function AuthField({
  label,
  name,
  autoComplete,
  error,
  ...input
}: InputProps & { label: string; name: string; autoComplete: string; error?: string }) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div>
      <label htmlFor={id} className="smallcaps-garamond mb-1 block text-[16px] text-ink-600">
        {label}
      </label>
      <input
        id={id}
        name={name}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(
          'h-[46px] w-full rounded-[6px] border bg-paper-live px-3 text-[18px] text-ink-900 placeholder:italic placeholder:text-ink-400 transition-[border-color] duration-150 focus-visible:border-(--focus) focus-visible:outline-offset-1',
          error ? 'border-danger' : 'border-border-strong',
        )}
        {...input}
      />
      {error && (
        <p id={errorId} className="mt-1 text-[15px] text-danger font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
